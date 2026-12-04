// Reúne todas las pruebas. Usan una base de datos aparte para no tocar la sesión real.
import { useDatabase } from '../js/storage/db.js';
import { run } from './runner.js';
import { restoreFetch } from './helpers.js';
import './pkce.test.js';
import './logger.test.js';
import './auth.test.js';
import './api.test.js';
import './services.test.js';
import './player.test.js';
import './profile.test.js';
import './nlu.test.js';
import './engine.test.js';

useDatabase('personal-dj-pruebas');
await run();
restoreFetch();
