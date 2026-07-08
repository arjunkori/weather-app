import cron, { type ScheduledTask } from 'node-cron';

import type { WeatherService } from '../services/weather.service';
import { createLogger } from '../utils/logger';

const log = createLogger('refresh-job');

export interface RefreshJobDeps {
  weatherService: WeatherService;
  cronExpression: string;
  enabled: boolean;
}

/**
 * Scheduled background job that keeps every tracked city's weather data warm.
 *
 * Design notes:
 *  - Runs on the same cadence as the cache TTL (default: every 6 hours) so that
 *    interactive requests almost always hit fresh cached data.
 *  - Guards against overlapping executions with a re-entrancy flag: if a refresh
 *    is still running when the next tick fires (e.g. slow upstream), the tick is
 *    skipped rather than piling up concurrent runs.
 */
export class RefreshJob {
  private task: ScheduledTask | null = null;
  private isRunning = false;

  constructor(private readonly deps: RefreshJobDeps) {}

  start(): void {
    if (!this.deps.enabled) {
      log.info('Refresh job is disabled via configuration; not scheduling');
      return;
    }

    if (!cron.validate(this.deps.cronExpression)) {
      throw new Error(`Invalid REFRESH_CRON expression: "${this.deps.cronExpression}"`);
    }

    this.task = cron.schedule(this.deps.cronExpression, () => {
      void this.run();
    });

    log.info({ cron: this.deps.cronExpression }, 'Refresh job scheduled');
  }

  /** Execute one refresh pass. Exposed for tests and manual triggering. */
  async run(): Promise<void> {
    if (this.isRunning) {
      log.warn('Previous refresh still running; skipping this tick');
      return;
    }

    this.isRunning = true;
    try {
      const summary = await this.deps.weatherService.refreshAllTrackedCities();
      log.info(summary, 'Scheduled refresh finished');
    } catch (error) {
      log.error({ err: error }, 'Scheduled refresh failed');
    } finally {
      this.isRunning = false;
    }
  }

  stop(): void {
    this.task?.stop();
    this.task = null;
    log.info('Refresh job stopped');
  }
}
