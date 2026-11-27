import {defineConfig} from '@playwright/test'
export default defineConfig({
 testDir:'./tests',fullyParallel:false,workers:1,timeout:20000,
 use:{baseURL:'http://127.0.0.1:4173',headless:true,launchOptions:{executablePath:process.env.CHROME_PATH}},
 webServer:{command:process.env.TORAKKU_TEST_DEV?'npm run dev -- --host 127.0.0.1 --port 4173 --strictPort':'npm run preview -- --host 127.0.0.1 --port 4173',url:'http://127.0.0.1:4173',reuseExistingServer:!process.env.CI},
 reporter:'list'
})
