package com.alshams.craft;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;

/**
 * Lightweight periodic JobService watchdog that revives ShamsForegroundService
 * if the Android OS terminates it under extreme memory pressure.
 */
public class ShamsWatchdogJobService extends JobService {

    private static final int JOB_ID = 7011;
    private static final long PERIODIC_INTERVAL_MS = 15L * 60L * 1000L;

    public static void schedule(Context context) {
        if (context == null) return;
        JobScheduler scheduler = (JobScheduler) context.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (scheduler == null) return;

        ComponentName componentName = new ComponentName(context, ShamsWatchdogJobService.class);
        JobInfo jobInfo = new JobInfo.Builder(JOB_ID, componentName)
                .setPeriodic(PERIODIC_INTERVAL_MS)
                .setPersisted(true)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_NONE)
                .build();
        try {
            scheduler.schedule(jobInfo);
        } catch (Exception ignored) {
        }
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        if (!ShamsForegroundService.isRunning()) {
            ShamsForegroundService.startUnified(getApplicationContext());
        }
        jobFinished(params, false);
        return false;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }
}
