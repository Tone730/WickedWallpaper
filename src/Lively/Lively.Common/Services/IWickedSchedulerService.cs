using System;
using System.Threading.Tasks;

namespace Lively.Common.Services
{
    /// <summary>
    /// Wicked scheduler + profiles: evaluates time-of-day rules and the
    /// battery override, and applies the winning profile (wallpaper +
    /// settings). See docs/SCHEDULER_PROFILES.md.
    /// </summary>
    public interface IWickedSchedulerService : IDisposable
    {
        bool IsRunning { get; }
        string LastAppliedProfileId { get; }
        string LastReason { get; }
        void Start();
        void Stop();
        /// <summary>Evaluate the schedule right now and apply if changed.</summary>
        Task EvaluateNowAsync();
        /// <summary>Manually apply a profile by id (also sets it active).</summary>
        Task<bool> ApplyProfileAsync(string profileId);
    }
}
