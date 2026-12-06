import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export interface PlanChoice {
  key: string;
  name: string;
  /** Ready-to-print price line, so the card never formats or invents a number. */
  priceText: string;
  /** Optional second line: workspaces, trial badge, whatever the screen wants to say. */
  noteText?: string;
  badgeText?: string;
}

/** The plan cards, shared by sign-up and profile completion so the two screens cannot drift. */
@Component({
  selector: 'app-plan-cards',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset class="plans">
      @if (legend()) { <legend>{{ legend() }}</legend> }
      @for (p of rows(); track p.key) {
        <label class="plan" [class.on]="selected() === p.key">
          <input type="radio" [name]="groupName()" [value]="p.key" [checked]="selected() === p.key" (change)="pick.emit(p.key)" />
          <b>{{ p.name }}</b>
          <span class="price">{{ p.priceText }}</span>
          @if (p.noteText) { <span class="ws">{{ p.noteText }}</span> }
          @if (p.badgeText) { <span class="ws trialws">{{ p.badgeText }}</span> }
        </label>
      }
    </fieldset>
  `,
  styles: [`
    .plans { border: 0; padding: 0; margin: 6px 0 0; display: grid; gap: 10px; }
    legend { font-weight: 700; font-size: 14px; margin-bottom: 8px; color: #f6e9dc; }
    .plan {
      display: grid; grid-template-columns: 1fr auto; gap: 2px 10px; align-items: baseline;
      border: 1.5px solid rgba(246,233,220,.25); border-radius: 12px; padding: 12px 16px; cursor: pointer;
      color: #f6e9dc; font-family: Almarai, 'Segoe UI', Tahoma, system-ui, sans-serif;
    }
    .plan input { position: absolute; opacity: 0; pointer-events: none; }
    .plan b { font-family: Kufam, Almarai, system-ui, sans-serif; font-size: 17px; }
    .plan .price { color: #e9b44c; font-weight: 700; font-size: 14px; }
    .plan .ws { grid-column: 1 / -1; color: #d9c0b3; font-size: 13px; }
    .plan .trialws { color: #e9b44c; font-weight: 700; }
    .plan.on { border-color: #e9b44c; background: rgba(233,180,76,.12); }
  `],
})
export class PlanCardsComponent {
  readonly rows = input<PlanChoice[]>([]);
  readonly selected = input<string | null>(null);
  readonly legend = input<string>('');
  readonly groupName = input<string>('plan-' + Math.random().toString(36).slice(2, 8));
  readonly pick = output<string>();
}
