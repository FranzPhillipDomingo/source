using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;

// ADLX read-only validation. The only setters populate detached point objects.
// There is no call to SetFanTuningStates or any hardware tuning setter.
static class ValidateAdrenalin
{
    [DllImport("amdadlx64.dll", CallingConvention = CallingConvention.Cdecl)]
    static extern int ADLXQueryFullVersion(out ulong version);
    [DllImport("amdadlx64.dll", CallingConvention = CallingConvention.Cdecl)]
    static extern int ADLXInitialize(ulong version, out IntPtr system);
    [DllImport("amdadlx64.dll", CallingConvention = CallingConvention.Cdecl)]
    static extern int ADLXTerminate();

    [StructLayout(LayoutKind.Sequential)]
    struct Range
    {
        public int Min, Max, Step;
        public override string ToString() { return string.Format("{0}–{1} step {2}", Min, Max, Step); }
    }
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int GetObject(IntPtr self, out IntPtr output);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate uint ListSize(IntPtr self);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int ListAt(IntPtr self, uint index, out IntPtr output);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int ReadString(IntPtr self, out IntPtr text);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int DeviceService(IntPtr self, IntPtr gpu, out IntPtr output);
    [UnmanagedFunctionPointer(CallingConvention.StdCall, CharSet = CharSet.Unicode)] delegate int Query(IntPtr self, string iid, out IntPtr output);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int Release(IntPtr self);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int GetRanges(IntPtr self, out Range speed, out Range temperature);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int GetRange(IntPtr self, out int min, out int max);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int GetFlag(IntPtr self, out byte value);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int ReadValue(IntPtr self, out int value);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int WriteValue(IntPtr self, int value);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int Validate(IntPtr self, IntPtr states, out int errorIndex);

    static T Method<T>(IntPtr instance, int index) where T : class
    {
        if (instance == IntPtr.Zero) throw new InvalidOperationException("ADLX returned an empty interface.");
        var address = Marshal.ReadIntPtr(Marshal.ReadIntPtr(instance), index * IntPtr.Size);
        return Marshal.GetDelegateForFunctionPointer(address, typeof(T)) as T;
    }

    static void Check(int result, string step)
    {
        if (result != 0 && result != 1 && result != 2)
            throw new InvalidOperationException(step + " returned ADLX_RESULT " + result);
    }

    static int Main(string[] args)
    {
        if (args.Length != 1) return 2;
        var references = new Stack<IntPtr>();
        bool initialized = false;
        try
        {
            var values = File.ReadLines(args[0]).Skip(1).Select(row =>
                row.Split(',').Select(value => int.Parse(value, CultureInfo.InvariantCulture)).ToArray()).ToArray();
            if (values.Length != 5 || values.Any(point => point.Length != 2))
                throw new InvalidOperationException("Expected five temperature,PWM points in the CSV.");

            IntPtr system, list, gpu = IntPtr.Zero, services, baseTuning, manual, performance, metrics;
            ulong version;
            Check(ADLXQueryFullVersion(out version), "ADLX version query");
            Check(ADLXInitialize(version, out system), "ADLX initialize");
            initialized = true;
            Check(Method<GetObject>(system, 1)(system, out list), "Enumerate GPUs");
            references.Push(list);
            uint count = Method<ListSize>(list, 3)(list);
            for (uint index = 0; index < count; index++)
            {
                IntPtr item, name;
                Check(Method<ListAt>(list, 11)(list, index, out item), "Read GPU");
                references.Push(item);
                Check(Method<ReadString>(item, 7)(item, out name), "Read GPU name");
                if (Marshal.PtrToStringAnsi(name) == "AMD Radeon RX 9070 GRE") { gpu = item; break; }
            }
            if (gpu == IntPtr.Zero) throw new InvalidOperationException("The RX 9070 GRE was not found.");
            Console.WriteLine("GPU: AMD Radeon RX 9070 GRE");
            Check(Method<GetObject>(system, 9)(system, out performance), "Read performance monitoring");
            references.Push(performance);
            Check(Method<DeviceService>(performance, 21)(performance, gpu, out metrics), "Read metric ranges");
            references.Push(metrics);
            int min, max;
            if (Method<GetRange>(metrics, 16)(metrics, out min, out max) == 0) Console.WriteLine("Edge telemetry range: {0}–{1} C", min, max);
            if (Method<GetRange>(metrics, 17)(metrics, out min, out max) == 0) Console.WriteLine("Hotspot telemetry range: {0}–{1} C", min, max);
            IntPtr extended;
            if (Method<Query>(metrics, 2)(metrics, "IADLXGPUMetricsSupport1", out extended) == 0)
            {
                references.Push(extended);
                if (Method<GetRange>(extended, 26)(extended, out min, out max) == 0)
                    Console.WriteLine("VRAM telemetry range: {0}–{1} C", min, max);
            }
            Check(Method<GetObject>(system, 8)(system, out services), "Read GPU tuning");
            references.Push(services);
            Check(Method<DeviceService>(services, 16)(services, gpu, out baseTuning), "Read manual fan tuning");
            references.Push(baseTuning);
            Check(Method<Query>(baseTuning, 2)(baseTuning, "IADLXManualFanTuning", out manual), "Read manual fan interface");
            references.Push(manual);

            Range speed, temperature;
            Check(Method<GetRanges>(manual, 3)(manual, out speed, out temperature), "Read tuning bounds");
            Console.WriteLine("Curve PWM range: " + speed);
            Console.WriteLine("Curve temperature range: " + temperature);
            byte zero;
            Check(Method<GetFlag>(manual, 9)(manual, out zero), "Read Zero RPM state");
            Console.WriteLine("Current Zero RPM: " + (zero != 0 ? "enabled" : "disabled"));
            var initial = CurrentCurve(manual);
            Console.WriteLine("Current curve: " + initial);

            IntPtr proposed;
            Check(Method<GetObject>(manual, 5)(manual, out proposed), "Get detached tuning states");
            references.Push(proposed);
            if (Method<ListSize>(proposed, 3)(proposed) != values.Length)
                throw new InvalidOperationException("Driver reported a different number of tuning slots.");
            for (uint index = 0; index < values.Length; index++)
            {
                IntPtr point;
                Check(Method<ListAt>(proposed, 11)(proposed, index, out point), "Read proposed point");
                references.Push(point);
                Check(Method<WriteValue>(point, 6)(point, values[index][0]), "Populate detached temperature");
                Check(Method<WriteValue>(point, 4)(point, values[index][1]), "Populate detached PWM");
            }
            int invalidIndex;
            int status = Method<Validate>(manual, 6)(manual, proposed, out invalidIndex);
            Console.WriteLine("Proposed curve: " + Describe(proposed));
            Console.WriteLine("Validation result: {0}, error index: {1}", status, invalidIndex);
            if (CurrentCurve(manual) != initial) throw new InvalidOperationException("Active curve changed during validation.");
            Console.WriteLine("Re-read active curve: identical.");
            return status == 0 ? 0 : 1;
        }
        catch (Exception problem)
        {
            Console.Error.WriteLine(problem.Message);
            return 1;
        }
        finally
        {
            while (references.Count > 0)
            {
                var obj = references.Pop();
                Method<Release>(obj, 1)(obj);
            }
            if (initialized) ADLXTerminate();
        }
    }

    static string CurrentCurve(IntPtr manual)
    {
        IntPtr states;
        Check(Method<GetObject>(manual, 4)(manual, out states), "Read current tuning states");
        try { return Describe(states); }
        finally { Method<Release>(states, 1)(states); }
    }

    static string Describe(IntPtr states)
    {
        var points = new List<string>();
        uint count = Method<ListSize>(states, 3)(states);
        for (uint index = 0; index < count; index++)
        {
            IntPtr point;
            Check(Method<ListAt>(states, 11)(states, index, out point), "Read tuning point");
            try
            {
                int temperature, speed;
                Check(Method<ReadValue>(point, 5)(point, out temperature), "Read point temperature");
                Check(Method<ReadValue>(point, 3)(point, out speed), "Read point PWM");
                points.Add(temperature + " C / " + speed + "%");
            }
            finally { Method<Release>(point, 1)(point); }
        }
        return string.Join(", ", points);
    }
}
