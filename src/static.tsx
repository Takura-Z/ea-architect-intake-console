import { createRoot } from 'react-dom/client';
import { Index } from './routes/index';
import './styles.css';

const container = document.getElementById('root');
if (container) createRoot(container).render(<Index />);