import { useSettings } from '../context/SettingsContext';
import { useTranslatedFilename } from '../utils/useFilenameTranslation';

interface Props {
  name: string;
  className?: string;
  style?: React.CSSProperties;
  prefix?: string;
  suffix?: string;
}

/** Shows the translated file name next to the original name. */
export function TranslatedFileName({ name, className, style, prefix = '(', suffix = ')' }: Props) {
  const { settings } = useSettings();
  const translated = useTranslatedFilename(name, settings.lang, settings.showFileNameTranslation);
  if (!settings.showFileNameTranslation || !translated || translated === name) return null;
  return <span className={className} style={style}>{prefix}{translated}{suffix}</span>;
}
