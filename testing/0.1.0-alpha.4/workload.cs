using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

// Repeatable CPU (standard / heavy multi-accumulator) and paced D3D11 compute workload.
// Only the Radeon RX 9070 GRE on this host is accepted by the GPU worker.
static class Workload
{
    const uint AmdVendorId = 0x1002;
    const uint RadeonDeviceId = 0x7550;
    const uint GigabyteSubsystemId = 0x242E1458;
    const uint Groups = 2560;
    const uint BufferSize = Groups * 64 * 16;
    static long proof;

    const string Shader = @"
RWStructuredBuffer<float4> results : register(u0);
[numthreads(64, 1, 1)]
void main(uint3 id : SV_DispatchThreadID) {
    float4 v = float4(id.x % 131, id.x % 17, id.x % 39, id.x % 53) * .013 + .45;
    [loop] for (uint i = 0; i < 480; ++i) {
        float4 x = frac(v.wzxy * 1.717 + v.yxwz * 1.341 + i * .009);
        v = sin(x * 4.13) * rsqrt(x + .31) + cos(v.zwxy * 1.123 + x);
    }
    results[id.x] = v;
}";

    static int Main(string[] args)
    {
        int seconds, threads;
        if (args.Length < 3 || args.Length > 4 || !int.TryParse(args[1], out seconds) ||
            !int.TryParse(args[2], out threads) || seconds < 1 || seconds > 600 ||
            threads < 0 || threads > Environment.ProcessorCount ||
            (args[0] != "cpu" && args[0] != "cpu-heavy" && args[0] != "gpu" && args[0] != "combined" && args[0] != "combined-heavy"))
            return 2;
        bool heavy = args[0].EndsWith("-heavy") || (args.Length == 4 && args[3] == "heavy");
        try
        {
            Process.GetCurrentProcess().PriorityClass = heavy ? ProcessPriorityClass.Normal : ProcessPriorityClass.BelowNormal;
            using (var gpu = (args[0] == "cpu" || args[0] == "cpu-heavy") ? null : new GpuLoad())
            {
                var timer = Stopwatch.StartNew();
                var workers = new Thread[args[0] == "gpu" ? 0 : threads];
                for (int index = 0; index < workers.Length; index++)
                {
                    int seed = index + 1;
                    workers[index] = new Thread(() => { if (heavy) CpuHeavyLoop(timer, seconds, seed); else CpuLoop(timer, seconds, seed); });
                    workers[index].IsBackground = true;
                    workers[index].Priority = heavy ? ThreadPriority.Normal : ThreadPriority.BelowNormal;
                    workers[index].Start();
                }
                int dispatches = 0;
                bool isCombined = args[0].StartsWith("combined");
                while (gpu != null && timer.Elapsed.TotalSeconds < seconds)
                {
                    gpu.Batch();
                    dispatches++;
                    if (isCombined) Thread.Sleep(0);
                }
                foreach (var worker in workers) worker.Join();
                Console.WriteLine("Mode={0} CPU threads={1} D3D dispatches={2} elapsed={3:F2}s process CPU time={4:F2}s",
                    args[0], workers.Length, dispatches, timer.Elapsed.TotalSeconds, Process.GetCurrentProcess().TotalProcessorTime.TotalSeconds);
            }
            return 0;
        }
        catch (Exception problem)
        {
            Console.Error.WriteLine(problem);
            return 1;
        }
    }

    static void CpuLoop(Stopwatch timer, int seconds, int seed)
    {
        double state = seed;
        while (timer.Elapsed.TotalSeconds < seconds)
        {
            for (int i = 0; i < 4096; i++)
            {
                state = Math.Sqrt(state * 1.6108 + 0.417);
                state += Math.Cos(state);
            }
        }
        Interlocked.Add(ref proof, (long)(state * 10000));
    }

    // Eight independent FP + integer accumulators plus L1 cache array mixing
    // to exercise wide execution pipelines and reach realistic sustained CPU thermal load.
    static void CpuHeavyLoop(Stopwatch timer, int seconds, int seed)
    {
        double a0 = seed * 0.13 + 1.1, a1 = seed * 0.27 + 2.3, a2 = seed * 0.41 + 3.7, a3 = seed * 0.53 + 4.9;
        double a4 = seed * 0.67 + 5.3, a5 = seed * 0.79 + 6.1, a6 = seed * 0.89 + 7.7, a7 = seed * 0.97 + 8.3;
        ulong u0 = ((ulong)seed) * 0x9E3779B97F4A7C15UL, u1 = u0 ^ 0xBF58476D1CE4E5B9UL;
        var scratch = new double[2048];
        for (int i = 0; i < scratch.Length; i++) scratch[i] = (i + seed) * 0.00123;
        int idx = 0;
        while (timer.Elapsed.TotalSeconds < seconds)
        {
            for (int i = 0; i < 4096; i++)
            {
                double m = scratch[idx];
                a0 = a0 * 1.00000017 + m * 0.9999993 + 0.13;
                a1 = a1 * 0.99999983 + a0 * 0.0000011 + 0.29;
                a2 = Math.Sqrt(a2 * 1.0001 + 1.37) + m * 0.01;
                a3 = Math.Sin(a3 * 0.713 + 0.5) * 1.41 + 2.1;
                a4 = a4 * 1.00000031 - a5 * 0.0000007 + 0.41;
                a5 = Math.Cos(a5 * 0.619 + 0.3) * 1.73 + 2.5;
                a6 = Math.Sqrt(a6 * 1.0002 + 2.11) + a4 * 0.0001;
                a7 = a7 * 0.99999971 + a6 * 0.0000019 + 0.59;
                u0 = (u0 * 6364136223846793005UL + 1442695040888963407UL) ^ (u1 >> 17);
                u1 = (u1 * 2862933555777941757UL + 3037000493UL) ^ (u0 << 13);
                scratch[idx] = (a0 + a1 - a4) * 0.5 + 1.0;
                idx = (idx + 7) & 2047;
                if (a0 > 1e6) { a0 *= 1e-4; a1 *= 1e-4; a4 *= 1e-4; a7 *= 1e-4; }
            }
        }
        Interlocked.Add(ref proof, (long)(a0 + a1 + a2 + a3 + a4 + a5 + a6 + a7) + (long)u0 + (long)u1);
    }

    [StructLayout(LayoutKind.Sequential)] struct BufferDescription { public uint Size, Usage, BindFlags, CpuFlags, MiscFlags, Stride; }
    [StructLayout(LayoutKind.Sequential)] struct UnorderedView { public uint Format, ViewDimension, FirstElement, ElementCount, Flags; }
    [StructLayout(LayoutKind.Sequential)] struct MappedData { public IntPtr Data; public uint RowPitch, DepthPitch; }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct AdapterDescription
    {
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string Name;
        public uint VendorId, DeviceId, SubsystemId, Revision;
        public UIntPtr VideoMemory, SystemMemory, SharedMemory;
        public long Luid;
    }

    [DllImport("d3d11.dll")] static extern int D3D11CreateDevice(IntPtr adapter, uint driverType, IntPtr software, uint flags, IntPtr featureLevels, uint featureLevelCount, uint sdkVersion, out IntPtr device, out uint level, out IntPtr context);
    [DllImport("dxgi.dll")] static extern int CreateDXGIFactory1(ref Guid iid, out IntPtr factory);
    [DllImport("d3dcompiler_47.dll", CharSet = CharSet.Ansi, ExactSpelling = true)] static extern int D3DCompile(byte[] text, UIntPtr length, string name, IntPtr macros, IntPtr include, string entry, string profile, uint flags1, uint flags2, out IntPtr bytecode, out IntPtr errors);

    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int EnumAdapter(IntPtr self, uint index, out IntPtr adapter);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int DescribeAdapter(IntPtr self, out AdapterDescription description);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate IntPtr BlobData(IntPtr self);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate UIntPtr BlobSize(IntPtr self);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int CreateShader(IntPtr self, IntPtr code, UIntPtr size, IntPtr link, out IntPtr shader);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int CreateBuffer(IntPtr self, ref BufferDescription info, IntPtr data, out IntPtr buffer);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int CreateView(IntPtr self, IntPtr resource, ref UnorderedView info, out IntPtr view);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate void SetShader(IntPtr self, IntPtr shader, IntPtr instances, uint count);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate void SetView(IntPtr self, uint slot, uint count, ref IntPtr views, IntPtr initialCounts);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate void Dispatch(IntPtr self, uint x, uint y, uint z);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate void CopyResource(IntPtr self, IntPtr destination, IntPtr source);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int Map(IntPtr self, IntPtr resource, uint subresource, uint mode, uint flags, out MappedData data);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate void Unmap(IntPtr self, IntPtr resource, uint subresource);

    static T Vtable<T>(IntPtr obj, int slot) where T : class
    {
        var address = Marshal.ReadIntPtr(Marshal.ReadIntPtr(obj), slot * IntPtr.Size);
        return Marshal.GetDelegateForFunctionPointer(address, typeof(T)) as T;
    }
    static void Check(int result) { if (result < 0) Marshal.ThrowExceptionForHR(result); }
    static void Release(IntPtr reference) { if (reference != IntPtr.Zero) Marshal.Release(reference); }

    sealed class GpuLoad : IDisposable
    {
        IntPtr device, context, shader, results, staging, output;
        Dispatch dispatch; CopyResource copy; Map map; Unmap unmap;

        public GpuLoad()
        {
            IntPtr factory = IntPtr.Zero, adapter = IntPtr.Zero, code = IntPtr.Zero, errors = IntPtr.Zero;
            try
            {
                var factoryInterface = new Guid("770aae78-f26f-4dba-a829-253c83d1b387");
                Check(CreateDXGIFactory1(ref factoryInterface, out factory));
                var enumerate = Vtable<EnumAdapter>(factory, 7);
                for (uint index = 0; ; index++)
                {
                    int result = enumerate(factory, index, out adapter);
                    if (result == unchecked((int)0x887A0002)) break;
                    Check(result);
                    AdapterDescription description;
                    Check(Vtable<DescribeAdapter>(adapter, 8)(adapter, out description));
                    if (description.VendorId == AmdVendorId && description.DeviceId == RadeonDeviceId &&
                        description.SubsystemId == GigabyteSubsystemId)
                    {
                        Console.WriteLine("D3D adapter: " + description.Name);
                        break;
                    }
                    Release(adapter);
                    adapter = IntPtr.Zero;
                }
                if (adapter == IntPtr.Zero) throw new InvalidOperationException("RX 9070 GRE adapter was not found.");
                uint level;
                Check(D3D11CreateDevice(adapter, 0, IntPtr.Zero, 0, IntPtr.Zero, 0, 7, out device, out level, out context));
                var source = Encoding.ASCII.GetBytes(Shader);
                int compile = D3DCompile(source, new UIntPtr((uint)source.Length), "fan-test.hlsl", IntPtr.Zero,
                    IntPtr.Zero, "main", "cs_5_0", 1 << 15, 0, out code, out errors);
                if (compile < 0 && errors != IntPtr.Zero)
                    Console.Error.WriteLine(Marshal.PtrToStringAnsi(Vtable<BlobData>(errors, 3)(errors)));
                Check(compile);
                Check(Vtable<CreateShader>(device, 18)(device, Vtable<BlobData>(code, 3)(code),
                    Vtable<BlobSize>(code, 4)(code), IntPtr.Zero, out shader));
                var buffer = new BufferDescription { Size = BufferSize, BindFlags = 0x80, MiscFlags = 0x40, Stride = 16 };
                Check(Vtable<CreateBuffer>(device, 3)(device, ref buffer, IntPtr.Zero, out results));
                buffer = new BufferDescription { Size = BufferSize, Usage = 3, CpuFlags = 0x20000 };
                Check(Vtable<CreateBuffer>(device, 3)(device, ref buffer, IntPtr.Zero, out staging));
                var view = new UnorderedView { ViewDimension = 1, ElementCount = Groups * 64 };
                Check(Vtable<CreateView>(device, 8)(device, results, ref view, out output));
                Vtable<SetView>(context, 68)(context, 0, 1, ref output, IntPtr.Zero);
                Vtable<SetShader>(context, 69)(context, shader, IntPtr.Zero, 0);
                dispatch = Vtable<Dispatch>(context, 41);
                copy = Vtable<CopyResource>(context, 47);
                map = Vtable<Map>(context, 14);
                unmap = Vtable<Unmap>(context, 15);
            }
            catch { Dispose(); throw; }
            finally { Release(errors); Release(code); Release(adapter); Release(factory); }
        }

        public void Batch()
        {
            dispatch(context, Groups, 1, 1);
            copy(context, staging, results);
            MappedData sample;
            Check(map(context, staging, 0, 1, 0, out sample));
            proof ^= Marshal.ReadInt32(sample.Data);
            unmap(context, staging, 0);
        }

        public void Dispose()
        {
            Release(context); Release(output); Release(staging); Release(results); Release(shader); Release(device);
        }
    }
}
