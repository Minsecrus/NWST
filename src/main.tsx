import { createRoot } from 'react-dom/client'
import { App } from './App'
import { Only } from './dev/Only'
import { speed } from './kernel/runner'
import { game, only } from './kernel/store'
import { installConsole } from './legacy/f12_console_hooks'
import { ready } from './world/parts'
import './styles/base.css'

installConsole()
if (location.hostname.endsWith('.github.io') && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw-legacy-gateway.js')
if (import.meta.env.DEV) Object.assign(window, { __nwst: { game, speed } })
void ready.then(() => createRoot(document.getElementById('root')!).render(only !== null ? <Only /> : <App />))
