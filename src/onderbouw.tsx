import { render } from 'preact';
import { SchoolApp } from './ui/SchoolApp';
import { startSchoolSync } from './ui/schoolStore';
import './styles.css';
import './path.css';
import './cards.css';
import './onderbouw.css';

startSchoolSync('onderbouw');
const root = document.getElementById('app');
if (root) render(<SchoolApp page="onderbouw" />, root);
