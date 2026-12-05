import { createRoot } from 'react-dom/client'
import { localizeDocument } from '../i18n/document'
import { App } from './App'
import './styles.css'

localizeDocument()
createRoot(document.getElementById('root')!).render(<App />)
