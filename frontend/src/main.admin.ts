import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

// Standalone admin console build: mounts only the sign-in screen and /admin.
(window as unknown as { __QARRARAT_ADMIN__?: boolean }).__QARRARAT_ADMIN__ = true;

bootstrapApplication(App, appConfig).catch((err) => console.error(err));
