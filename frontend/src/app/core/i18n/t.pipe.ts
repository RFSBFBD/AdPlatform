import { Pipe, PipeTransform, inject } from '@angular/core';
import { I18nService } from './i18n.service';

/** {{ 'nav.dashboard' | t }} or {{ 'plan.left' | t:{ n: 3 } }}. Re-evaluates when the language changes. */
@Pipe({ name: 't', standalone: true, pure: false })
export class TPipe implements PipeTransform {
  private readonly i18n = inject(I18nService);
  transform(key: string, params?: Record<string, unknown>): string {
    this.i18n.lang();
    return this.i18n.t(key, params);
  }
}

/** {{ 'admin.plans' | tEn }}: English only, for technical/admin screens that stay English whatever the UI language. */
@Pipe({ name: 'tEn', standalone: true, pure: false })
export class TEnPipe implements PipeTransform {
  private readonly i18n = inject(I18nService);
  transform(key: string, params?: Record<string, unknown>): string {
    return this.i18n.en(key, params);
  }
}
