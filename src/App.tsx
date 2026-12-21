import { useEffect, useState } from 'react';
import { UniversalLab } from './components/UniversalLab';
import { Language } from './engine/types';

export function App() {
  const [lang, setLang] = useState<Language>('en');
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return <UniversalLab lang={lang} setLang={setLang} />;
}

export default App;
