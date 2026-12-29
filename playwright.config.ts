import {defineConfig} from '@playwright/test';

export default defineConfig({
  testDir:'tests',
  testMatch:'**/*.spec.ts',
  timeout:45000,
  workers:2,
  use:{baseURL:'http://127.0.0.1:4173/rally-room/',viewport:{width:1366,height:850},trace:'retain-on-failure'},
  webServer:{command:'node scripts/preview.mjs',url:'http://127.0.0.1:4173/rally-room/',reuseExistingServer:true}
});
