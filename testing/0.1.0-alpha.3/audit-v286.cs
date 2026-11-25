using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Threading;

// This program instantiates the installed V286 curve and file-sensor classes in a
// separate, unprivileged process. It never creates a hardware provider or control.
static class Audit
{
    static Assembly library;
    static readonly CultureInfo Invariant = CultureInfo.InvariantCulture;
    static readonly string[] Keys = { "cpu", "edge", "hotspot", "vram", "ssd", "dimm1", "dimm3" };

    static Type Type(string name) { return library.GetType("FanControl." + name, true); }
    static object New(string name, params object[] args) { return New(Type(name), args); }
    static object New(Type type, params object[] args)
    {
        return Activator.CreateInstance(type, BindingFlags.Public | BindingFlags.NonPublic |
            BindingFlags.Instance, null, args, Invariant);
    }
    static object Get(object target, string name) { return target.GetType().GetProperty(name).GetValue(target, null); }
    static void Set(object target, string name, object value) { target.GetType().GetProperty(name).SetValue(target, value, null); }
    static object Call(object target, string name, params object[] args)
    {
        return target.GetType().GetMethod(name).Invoke(target, args);
    }

    sealed class Engine : IDisposable
    {
        readonly string folder = Path.Combine(Path.GetTempPath(), "fc-v286-audit-" + Guid.NewGuid().ToString("N"));
        readonly List<object> sensors = new List<object>();
        readonly List<object> curves = new List<object>();
        readonly List<object> demands = new List<object>();
        readonly string[] fileNames = new string[Keys.Length];

        public Engine(object config)
        {
            Directory.CreateDirectory(folder);
            var sensorList = New(Type("Domain.OrderedCollection`1").MakeGenericType(Type("Domain.CustomSensors.BaseCustomSensor")));
            var sensorRepo = New("Domain.Engine.CustomSensorRepository", sensorList);
            var logger = New("Domain.FileLogger", Path.Combine(folder, "audit.log"));
            var offsets = ((IEnumerable)Get(config, "CustomSensors")).Cast<object>().Take(Keys.Length).ToArray();
            var sources = new Dictionary<string, string>();
            for (int i = 0; i < Keys.Length; i++)
            {
                var sf = New("Serializable.SerializableFileSensor");
                fileNames[i] = Path.Combine(folder, Keys[i] + ".txt");
                Set(sf, "FileFullName", fileNames[i]);
                Set(sf, "NickName", Keys[i]);
                var sensor = New("Domain.CustomSensors.FileSensor", sf, logger);
                sensors.Add(sensor);
                Call(sensorList, "Add", sensor);
                var hardwareId = (string)Get(Get(offsets[i], "SelectedTempSource"), "Identifier");
                sources.Add(hardwareId, (string)Get(sensor, "Identifier"));
            }

            var curveList = New(Type("Domain.OrderedCollection`1").MakeGenericType(Type("Domain.FanCurves.BaseFanCurve")));
            var curveRepo = New("Domain.Engine.FanCurveRepository", curveList);
            foreach (var properties in (IEnumerable)Get(config, "FanCurves"))
            {
                var curveType = properties.GetType().Name.Replace("Serializable", "");
                object[] args;
                switch (curveType)
                {
                    case "GraphFanCurve":
                    case "TriggerFanCurve":
                        var selected = Get(properties, "SelectedTempSource");
                        Set(selected, "Identifier", sources[(string)Get(selected, "Identifier")]);
                        args = new[] { properties, sensorRepo };
                        break;
                    case "MixFanCurve": args = new[] { properties, curveRepo }; break;
                    case "FlatFanCurve": args = new[] { properties }; break;
                    default: throw new InvalidOperationException("Unexpected curve class " + curveType);
                }
                var curve = New("Domain.FanCurves." + curveType, args);
                curves.Add(curve);
                Call(curveList, "Add", curve);
            }
            foreach (var control in ((IEnumerable)Get(config, "Controls")).Cast<object>()
                .Where(control => (bool)Get(control, "Enable")))
                demands.Add(Call(curveRepo, "Get", Get(control, "SelectedFanCurve")));
        }

        public float?[] Tick(params float?[] values)
        {
            for (int i = 0; i < sensors.Count; i++)
            {
                if (values[i].HasValue) File.WriteAllText(fileNames[i], values[i].Value.ToString(Invariant));
                else File.Delete(fileNames[i]);
                Call(sensors[i], "Update");
                // The File sensor retains its last value if a file disappears.
                // Inject null directly to mimic an unavailable hardware reading.
                if (!values[i].HasValue)
                    Type("Domain.CustomSensors.BaseCustomSensor").GetProperty("Value").SetValue(sensors[i], null, null);
                var actual = (float?)Get(sensors[i], "Value");
                if (actual != values[i])
                    throw new InvalidOperationException("Synthetic " + Get(sensors[i], "Identifier") +
                        " expected " + values[i] + ", got " + actual);
            }
            foreach (var curve in curves) Call(curve, "Update");
            return demands.Select(curve => (float?)Call(curve, "GetCommand")).ToArray();
        }

        public float? CommandOf(string name)
        {
            return (float?)Call(curves.Single(curve => (string)Get(curve, "Name") == name), "GetCommand");
        }

        public void Dispose()
        {
            foreach (var curve in curves.OfType<IDisposable>()) curve.Dispose();
            foreach (string file in Directory.EnumerateFiles(folder)) File.Delete(file);
            Directory.Delete(folder);
        }
    }

    static object Load(string installFolder, string profile)
    {
        if (library == null)
        {
            AppDomain.CurrentDomain.AssemblyResolve += (sender, request) => {
                var dll = Path.Combine(installFolder, new AssemblyName(request.Name).Name + ".dll");
                return File.Exists(dll) ? Assembly.LoadFrom(dll) : null;
            };
            library = Assembly.LoadFrom(Path.Combine(installFolder, "FanControl.Library.dll"));
        }
        var json = Assembly.LoadFrom(Path.Combine(installFolder, "Newtonsoft.Json.dll"));
        var jsonObject = json.GetType("Newtonsoft.Json.Linq.JObject", true);
        var document = jsonObject.GetMethod("Parse", new[] { typeof(string) }).Invoke(null, new[] { File.ReadAllText(profile) });
        var fanControl = jsonObject.GetProperty("Item", new[] { typeof(string) }).GetValue(document, new object[] { "FanControl" });
        var settingsType = json.GetType("Newtonsoft.Json.JsonSerializerSettings", true);
        var settings = New(settingsType);
        var converters = (IList)Get(settings, "Converters");
        converters.Add(New("Domain.CalibrationPointJsonConverter"));
        AddMapping(converters, "ISensorId", "SerializableSensorId");
        AddMapping(converters, "IControlConfig", "SerializableControlConfig");
        AddMapping(converters, "IHysteresisConfig", "SerializableHysteresisConfig");
        AddMapping(converters, "IResponseTimeConfig", "SerializableResponseTimeConfig");
        AddMapping(converters, "ISensorConfig", "SerializableSensorConfig", "SerializableOffsetSensor", "SerializableMixSensor");
        AddMapping(converters, "IFanCurveId", "SerializableFanCurve", "SerializableGraphFanCurve",
            "SerializableTriggerFanCurve", "SerializableMixFanCurve", "SerializableFlatFanCurve");
        return json.GetType("Newtonsoft.Json.JsonConvert", true)
            .GetMethod("DeserializeObject", new[] { typeof(string), typeof(Type), settingsType })
            .Invoke(null, new object[] { fanControl.ToString(), Type("Serializable.SerializableFanControlConfig"), settings });
    }

    static void AddMapping(IList converters, string contract, params string[] classes)
    {
        var contractType = Type("Serializable.Interfaces." + contract);
        if (classes.Length == 1)
        {
            converters.Add(New(Type("Serializable.InterfaceDeserializationMap`2").MakeGenericType(
                Type("Serializable." + classes[0]), contractType)));
            return;
        }
        var mapType = Type("Serializable.InterfaceDeserializationMap`1").MakeGenericType(contractType);
        var builder = mapType.GetMethod("GetBuilder").Invoke(null, null);
        var builderType = Type("Serializable.IDeserializationMapBuilder`1").MakeGenericType(contractType);
        foreach (string name in classes)
            builder = builderType.GetMethod("AddType").MakeGenericMethod(Type("Serializable." + name)).Invoke(builder, null);
        converters.Add(builderType.GetMethod("Build").Invoke(builder, null));
    }

    static void AssertOutput(string name, float?[] actual, params float[] expected)
    {
        Console.WriteLine("{0}: {1}", name, string.Join(", ", actual.Select(x => x.ToString())));
        for (int i = 0; i < expected.Length; i++)
            if (!actual[i].HasValue || Math.Abs(expected[i] - actual[i].Value) > .051f)
                throw new InvalidOperationException(name + " channel " + i + " expected " + expected[i] + ", got " + actual[i]);
    }

    static void Main(string[] args)
    {
        using (var engine = new Engine(Load(args[0], args[1])))
        {
            AssertOutput("Warm idle", engine.Tick(55, 46, 49, 50, 49, 44, 44), 24, 24, 18, 75);
            AssertOutput("CPU unavailable", engine.Tick(null, 46, 49, 50, 49, 44, 44), 70, 65, 18, 100);
            AssertOutput("CPU returns zero", engine.Tick(0, 46, 49, 50, 49, 44, 44), 70, 65, 18, 100);
            AssertOutput("CPU recovers", engine.Tick(55, 46, 49, 50, 49, 44, 44), 24, 24, 18, 75);
            AssertOutput("GPU hotspot unavailable", engine.Tick(55, 46, null, 50, 49, 44, 44), 24, 50, 50, 75);
            AssertOutput("All GPU telemetry unavailable", engine.Tick(55, null, null, null, 49, 44, 44), 24, 50, 50, 75);
            AssertOutput("All telemetry unavailable", engine.Tick(null, null, null, null, null, null, null), 70, 65, 50, 100);
            AssertOutput("CPU first sample at 90 C", engine.Tick(90, 46, 49, 50, 49, 44, 44), 100, 100, 39, 100);
            AssertOutput("CPU rebound", engine.Tick(87, 46, 49, 50, 49, 44, 44), 100, 100, 39, 100);
        }
        using (var engine = new Engine(Load(args[0], args[1])))
        {
            engine.Tick(55, 46, 49, 50, 49, 44, 44);
            AssertOutput("One CPU transient", engine.Tick(76, 46, 49, 50, 49, 44, 44), 24, 24, 18, 75);
            AssertOutput("GPU edge at 83 C", engine.Tick(55, 83, 49, 50, 49, 44, 44), 24, 100, 100, 75);
            AssertOutput("Full GPU airflow held through rebound", engine.Tick(55, 79, 49, 50, 49, 44, 44), 24, 100, 100, 75);
        }
        var idle = new float?[] { 55, 46, 49, 50, 49, 44, 44 };
        foreach (float boundary in new[] { 71f, 71.5f, 120f })
        {
            using (var engine = new Engine(Load(args[0], args[1])))
            {
                engine.Tick(idle);
                var warm = (float?[])idle.Clone();
                warm[5] = boundary;
                engine.Tick(warm);
                AssertOutput("Filtered DIMM graph in isolation at " + boundary + " C",
                    new[] { engine.CommandOf("B4 top exhaust · DIMM 1") }, 24);
            }
        }
        foreach (var sample in new[] { new[] { 2, 97 }, new[] { 3, 92 }, new[] { 4, 65 }, new[] { 5, 71 }, new[] { 6, 71 } })
        {
            using (var engine = new Engine(Load(args[0], args[1])))
            {
                engine.Tick(idle);
                var hot = (float?[])idle.Clone();
                hot[sample[0]] = sample[1];
                AssertOutput(Keys[sample[0]] + " at guard temperature", engine.Tick(hot),
                    24, 100, sample[0] <= 3 ? 100 : 18, 75);
            }
        }
        using (var engine = new Engine(Load(args[0], args[1])))
        {
            engine.Tick(idle);
            AssertOutput("Pump protection on first 88 C sample", engine.Tick(88, 46, 49, 50, 49, 44, 44),
                24, 24, 18, 100);
        }
        using (var engine = new Engine(Load(args[0], args[1])))
        {
            engine.Tick(idle);
            var warm = (float?[])idle.Clone();
            warm[0] = 76;
            AssertOutput("Sustained CPU demand starts at idle duty", engine.Tick(warm), 24, 24, 18, 75);
            for (int tick = 0; tick < 8; tick++) { Thread.Sleep(1000); engine.Tick(warm); }
            var sustained = engine.Tick(warm);
            if (sustained[0] < 44 || sustained[1] < 40)
                throw new InvalidOperationException("Sustained CPU demand failed to increase airflow.");
            Console.WriteLine("Sustained CPU rise: " + string.Join(", ", sustained.Select(x => x.ToString())));
            // Model one more above-threshold sample, followed by a genuine cooldown.
            engine.Tick(90, 46, 49, 50, 49, 44, 44);
            var cooling = engine.Tick(idle);
            AssertOutput("CPU full duty at beginning of cooldown", cooling, 100, 100, 22.14f, 100);
            for (int tick = 0; tick < 39; tick++) { Thread.Sleep(1000); cooling = engine.Tick(idle); }
            AssertOutput("CPU returns to warm-idle duty after cooldown", cooling, 24, 24, 18, 75);
        }
    }
}
