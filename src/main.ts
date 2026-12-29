import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';

bootstrapApplication(App).catch(console.error);
if ('serviceWorker' in navigator && location.hostname !== 'localhost' && location.port !== '4200') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      window.dispatchEvent(new Event('offline-unavailable'));
    });
  });
}
