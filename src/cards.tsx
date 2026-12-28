import { render } from 'preact';
import { CardsApp } from './ui/CardsApp';
import { startSync } from './ui/store';
import './styles.css';
import './path.css';
import './cards.css';

startSync('cards');
const root = document.getElementById('app');
if (root) render(<CardsApp />, root);
