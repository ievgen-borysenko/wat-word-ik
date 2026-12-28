import { render } from 'preact';
import { PathApp } from './ui/PathApp';
import { startSync } from './ui/store';
import './styles.css';
import './path.css';

startSync('path');
const root = document.getElementById('app');
if (root) render(<PathApp />, root);
