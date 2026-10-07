using System;
using System.Collections.Generic;
using UnityEngine;

namespace LanguageTown
{
    [Serializable] public class ReportArchive { public List<SessionReport> reports = new List<SessionReport>(); }
    public sealed class ReportStore
    {
        private const string Key = "LanguageTown.Reports.v1";
        public ReportArchive Archive { get; private set; }
        public string Error { get; private set; } = "";
        public ReportStore()
        {
            try { Archive = JsonUtility.FromJson<ReportArchive>(PlayerPrefs.GetString(Key, "{}")); }
            catch (Exception) { Error = "Saved reports could not be read. You can still practise this session."; }
            if (Archive == null || Archive.reports == null) Archive = new ReportArchive();
        }
        public bool Save(SessionReport report)
        {
            if (Archive.reports.Exists(r => r.id == report.id)) return true;
            Archive.reports.Insert(0, report);
            while (Archive.reports.Count > 20) Archive.reports.RemoveAt(Archive.reports.Count - 1);
            string json = JsonUtility.ToJson(Archive);
            while (System.Text.Encoding.UTF8.GetByteCount(json) > 700000 && Archive.reports.Count > 1)
            { Archive.reports.RemoveAt(Archive.reports.Count - 1); json = JsonUtility.ToJson(Archive); }
            try { PlayerPrefs.SetString(Key, json); PlayerPrefs.Save(); return true; }
            catch (Exception) { Error = "Storage is unavailable. This report remains available until you close the page."; return false; }
        }
    }
}
