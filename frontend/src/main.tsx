import { createRoot } from 'react-dom/client';
import { App } from './App';
import { RecoveryBoundary } from './components/RecoveryBoundary';
import './styles.css';

createRoot(document.getElementById('root')!).render(<RecoveryBoundary><App /></RecoveryBoundary>);
