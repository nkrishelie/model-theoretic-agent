import { useState } from 'react';
import { UniversalLab } from './components/UniversalLab';
import { Language } from './engine/types';

export function App() {
  const [lang, setLang] = useState<Language>('ru');
  return <UniversalLab lang={lang} setLang={setLang} />;
}

export default App;
