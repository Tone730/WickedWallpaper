using System;
using System.IO;
using Newtonsoft.Json;

namespace Lively.Common.Helpers.Storage
{
    public static class JsonStorage<T>
    {
        public static T LoadData(string filePath)
        {
            // deserialize JSON directly from a file
            using StreamReader file = File.OpenText(filePath);
            var serializer = new JsonSerializer
            {
                //TypeNameHandling = TypeNameHandling.Auto
            };
            var tmp = (T)serializer.Deserialize(file, typeof(T));

            //if file is corrupted, json can return null.
            return (tmp != null ? tmp : throw new ArgumentNullException("json null/corrupt"));
        }

        public static void StoreData(string filePath, T data)
        {
            JsonSerializer serializer = new JsonSerializer
            {
                Formatting = Formatting.Indented,
                //serializer.Converters.Add(new JavaScriptDateTimeConverter());
                NullValueHandling = NullValueHandling.Include,
                //TypeNameHandling = TypeNameHandling.Auto,
            };

            // Atomic write: a crash or concurrent save mid-write used to leave
            // a truncated/corrupt file behind, which silently reset settings
            // and the wallpaper layout on next load.
            var tmpPath = filePath + ".tmp";
            using (StreamWriter sw = new StreamWriter(tmpPath))
            using (JsonWriter writer = new JsonTextWriter(sw))
            {
                serializer.Serialize(writer, data, typeof(T));
            }
            try
            {
                if (File.Exists(filePath))
                    File.Replace(tmpPath, filePath, null);
                else
                    File.Move(tmpPath, filePath);
            }
            catch (IOException)
            {
                // Target locked by a concurrent reader; overwrite in place.
                File.Copy(tmpPath, filePath, true);
                File.Delete(tmpPath);
            }
        }
    }
}
