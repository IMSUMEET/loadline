import {
  Cpu,
  Database,
  FolderArchive,
  Globe,
  HardDrive,
  Layers,
  Orbit,
  Server,
  Shield,
  ShieldAlert,
  Split,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react';

const ICON_MAP: Record<string, LucideIcon> = {
  Users,
  Globe,
  Shield,
  ShieldAlert,
  Split,
  Server,
  Cpu,
  Zap,
  Layers,
  Database,
  HardDrive,
  Orbit,
  FolderArchive,
};

export function ComponentIcon({
  name,
  className = 'w-4 h-4',
  style,
}: {
  name: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const Icon = ICON_MAP[name] ?? Server;
  return <Icon className={className} style={style} />;
}
