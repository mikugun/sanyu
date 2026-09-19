import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {fileURLToPath} from 'node:url';
export default defineConfig({root:fileURLToPath(new URL('./mobile',import.meta.url)),publicDir:fileURLToPath(new URL('./public',import.meta.url)),plugins:[react()],base:'/',build:{outDir:fileURLToPath(new URL('./android/app/src/main/assets',import.meta.url)),emptyOutDir:true,target:'es2022',sourcemap:false},define:{'process.env.NODE_ENV':'"production"'}});
