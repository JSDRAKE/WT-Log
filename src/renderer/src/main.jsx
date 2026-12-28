import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { LogWindow } from './LogWindow'
import './styles/index.css'

const isLogView = window.location.hash === '#/log'

createRoot(document.getElementById('root')).render(
  <StrictMode>{isLogView ? <LogWindow /> : <App />}</StrictMode>
)
