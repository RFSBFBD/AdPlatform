import { ChangeDetectionStrategy, Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core';

/**
 * Six single-digit boxes drawn over one real input. The input keeps the native
 * behaviour (paste, backspace, autofill from an email link, one-time-code
 * autocomplete); the boxes are only the picture, so nothing can desync.
 */
@Component({
  selector: 'app-code-input',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ci" [class.ci-error]="error()" (click)="focus()">
      <div class="ci-boxes" aria-hidden="true" [style.grid-template-columns]="'repeat(' + length() + ', 1fr)'">
        @for (cell of cells(); track $index) {
          <span class="ci-box" [class.filled]="cell !== ''" [class.caret]="focused() && cell === '' && $index === value().length">{{ cell }}</span>
        }
      </div>
      <input
        #field
        class="ci-field"
        type="text"
        inputmode="numeric"
        pattern="[0-9]*"
        autocomplete="one-time-code"
        [attr.maxlength]="length()"
        [attr.aria-label]="label()"
        [disabled]="disabled()"
        [value]="value()"
        (input)="onInput($event)"
        (focus)="focused.set(true)"
        (blur)="focused.set(false)" />
    </div>
  `,
  styles: [`
    .ci { position: relative; direction: ltr; display: block; cursor: text; }
    .ci-boxes { display: grid; gap: 10px; }
    .ci-box {
      display: grid; place-items: center; height: 56px; border-radius: 12px;
      border: 1.5px solid rgba(246,233,220,.28); background: #4a0e27;
      color: #f6e9dc; font: 800 22px/1 'Syne', 'Almarai', system-ui, sans-serif;
      font-variant-numeric: tabular-nums; transition: border-color .15s, box-shadow .15s;
    }
    .ci-box.filled { border-color: #e9b44c; }
    .ci-box.caret { border-color: #e9b44c; box-shadow: 0 0 0 3px rgba(233,180,76,.18); }
    .ci-error .ci-box { border-color: #ff7a6b; }
    .ci-field {
      position: absolute; inset: 0; width: 100%; height: 100%;
      opacity: 0; border: 0; background: transparent;
      font-size: 16px; letter-spacing: 2.6em; padding-inline-start: 1.3em;
      caret-color: transparent; cursor: text;
    }
    .ci-field:disabled { cursor: default; }
    @media (max-width: 420px) { .ci-box { height: 50px; font-size: 20px; } .ci-boxes { gap: 7px; } }
  `],
})
export class CodeInputComponent {
  readonly length = input<number>(6);
  readonly value = input<string>('');
  readonly label = input<string>('Verification code');
  readonly disabled = input<boolean>(false);
  readonly error = input<boolean>(false);
  readonly valueChange = output<string>();

  readonly focused = signal(false);

  readonly cells = computed(() => {
    const digits = this.value().split('');
    return Array.from({ length: this.length() }, (_, i) => digits[i] ?? '');
  });

  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');

  focus(): void {
    const el = this.field()?.nativeElement;
    if (el && !this.disabled()) el.focus();
  }

  onInput(event: Event): void {
    const el = event.target as HTMLInputElement;
    const digits = (el.value ?? '').replace(/\D/g, '').slice(0, this.length());
    el.value = digits;
    this.valueChange.emit(digits);
  }
}
