import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { VerifyEmailComponent } from './verify-email.component';

function render(params: Record<string, string>, verify = vi.fn(() => of({ success: true }))) {
  TestBed.configureTestingModule({
    imports: [VerifyEmailComponent],
    providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(params) } } },
      { provide: AuthService, useValue: { firebaseVerify: verify } },
    ],
  });
  const fixture = TestBed.createComponent(VerifyEmailComponent);
  fixture.detectChanges();
  return { fixture, verify };
}

describe('VerifyEmailComponent', () => {
  beforeEach(() => localStorage.clear());

  it('shows the confirmed state when Firebase sends the visitor back with no code', () => {
    const { fixture, verify } = render({});

    expect(fixture.componentInstance.state()).toBe('done');
    expect(fixture.nativeElement.textContent).toContain('تم تأكيد إيميلك');
    expect(verify).not.toHaveBeenCalled();
  });

  it('confirms the address with the code when the link carries one', () => {
    const { fixture, verify } = render({ mode: 'verifyEmail', oobCode: 'the-code' });

    expect(verify).toHaveBeenCalledTimes(1);
    expect(verify).toHaveBeenCalledWith('the-code');
    expect(fixture.componentInstance.state()).toBe('done');
    expect(fixture.nativeElement.textContent).toContain('تم تأكيد إيميلك');
  });

  it('offers a new link when Firebase rejects the code', () => {
    const { fixture } = render(
      { mode: 'verifyEmail', oobCode: 'stale-code' },
      vi.fn(() => throwError(() => new Error('INVALID_OOB_CODE'))),
    );

    expect(fixture.componentInstance.state()).toBe('failed');
    expect(fixture.nativeElement.textContent).toContain('لينك التأكيد مش صالح');
    expect(fixture.nativeElement.textContent).toContain('ابعتلي لينك جديد');
    expect(fixture.nativeElement.querySelector('a[href="/login"]')).not.toBeNull();
  });

  it('does not spend a code that belongs to another action', () => {
    const { fixture, verify } = render({ mode: 'resetPassword', oobCode: 'someone-elses-code' });

    expect(verify).not.toHaveBeenCalled();
    expect(fixture.componentInstance.state()).toBe('failed');
  });
});
