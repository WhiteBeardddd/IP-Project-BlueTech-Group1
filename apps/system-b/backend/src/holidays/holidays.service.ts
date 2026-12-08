import { ApiBearerAuth } from '@nestjs/swagger';
import {
  BadRequestException,
  Controller,
  Get,
  Global,
  Injectable,
  Logger,
  Module,
  Query,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PublicHoliday } from '@bluetech/shared';

/** External API #2: Nager.Date public holidays (https://date.nager.at/Api). No key required. */
const NAGER_URL = 'https://date.nager.at/api/v3/PublicHolidays';
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const TIMEOUT_MS = 8_000;

type NagerHoliday = { date: string; name: string; localName: string; types?: string[] };

/**
 * Philippine public holidays, used to mark attendance days, flag holidays in a
 * payroll period and show upcoming holidays on the dashboard. Results are cached
 * per year; if Nager is down, the last good copy (or an empty list) is served.
 */
@Injectable()
export class HolidaysService {
  private readonly logger = new Logger(HolidaysService.name);
  private readonly cache = new Map<number, { at: number; data: PublicHoliday[] }>();

  constructor(private readonly config: ConfigService) {}

  private get country(): string {
    return this.config.get<string>('HOLIDAY_COUNTRY_CODE') ?? 'PH';
  }

  async forYear(year: number): Promise<PublicHoliday[]> {
    const cached = this.cache.get(year);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.data;

    try {
      const res = await fetch(`${NAGER_URL}/${year}/${this.country}`, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`Nager.Date responded ${res.status}`);
      const raw = (await res.json()) as NagerHoliday[];
      const data = raw.map((h) => ({
        date: h.date,
        name: h.name,
        local_name: h.localName,
        types: h.types ?? [],
      }));
      this.cache.set(year, { at: Date.now(), data });
      return data;
    } catch (err) {
      this.logger.warn(`Holiday lookup for ${year} failed: ${err instanceof Error ? err.message : err}`);
      return cached?.data ?? [];
    }
  }

  /** Holidays between two ISO dates, inclusive. */
  async between(from: string, to: string): Promise<PublicHoliday[]> {
    const years = new Set([Number(from.slice(0, 4)), Number(to.slice(0, 4))]);
    const all = (await Promise.all([...years].map((y) => this.forYear(y)))).flat();
    return all.filter((h) => h.date >= from && h.date <= to);
  }

  async on(date: string): Promise<PublicHoliday | null> {
    return (await this.between(date, date))[0] ?? null;
  }

  async upcoming(fromDate: string, limit = 5): Promise<PublicHoliday[]> {
    const year = Number(fromDate.slice(0, 4));
    const list = [...(await this.forYear(year)), ...(await this.forYear(year + 1))];
    return list.filter((h) => h.date >= fromDate).slice(0, limit);
  }
}

@ApiBearerAuth()
@Controller('holidays')
export class HolidaysController {
  constructor(private readonly holidays: HolidaysService) {}

  /** GET /holidays?year=2026  or  /holidays?from=2026-12-01&to=2026-12-31  or  /holidays?upcoming=5 */
  @Get()
  async list(
    @Query('year') year?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('upcoming') upcoming?: string,
  ): Promise<PublicHoliday[]> {
    if (from && to) return this.holidays.between(from, to);
    if (upcoming) return this.holidays.upcoming(today(), Math.min(Number(upcoming) || 5, 20));
    const y = year ? Number(year) : new Date().getFullYear();
    if (!Number.isInteger(y) || y < 1975 || y > 2100) throw new BadRequestException('Invalid year');
    return this.holidays.forYear(y);
  }
}

/** Today's date in Manila (YYYY-MM-DD), independent of the server's timezone. */
export function today(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
}

@Global()
@Module({ providers: [HolidaysService], controllers: [HolidaysController], exports: [HolidaysService] })
export class HolidaysModule {}
