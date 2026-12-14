import type { ComponentType } from 'react'

import { DuotoneAddIcon } from './add'
import { DuotoneAlertsIcon } from './alerts'
import { DuotoneBackIcon } from './back'
import { DuotoneBatteryIcon } from './battery'
import { DuotoneCameraIcon } from './camera'
import { DuotoneCartIcon } from './cart'
import { DuotoneCloudIcon } from './cloud'
import { DuotoneCompassIcon } from './compass'
import { DuotoneDownloadIcon } from './download'
import { DuotoneFavoriteIcon } from './favorite'
import { DuotoneFeaturedIcon } from './featured'
import { DuotoneGithubIcon } from './github'
import { DuotoneHomeIcon } from './home'
import { DuotoneInfoIcon } from './info'
import { DuotoneInstantIcon } from './instant'
import { DuotoneKeyIcon } from './key'
import { DuotoneLinkedinIcon } from './linkedin'
import { DuotoneLocationIcon } from './location'
import { DuotoneLockIcon } from './lock'
import { DuotoneMessagesIcon } from './messages'
import { DuotoneMoonIcon } from './moon'
import { DuotoneMusicIcon } from './music'
import { DuotoneNextIcon } from './next'
import { DuotonePhoneIcon } from './phone'
import { DuotonePlayIcon } from './play'
import { DuotoneRainIcon } from './rain'
import { DuotoneRemoveIcon } from './remove'
import { DuotoneSecureIcon } from './secure'
import { DuotoneSunIcon } from './sun'
import { DuotoneTagIcon } from './tag'
import { DuotoneUpIcon } from './up'
import { DuotoneUploadIcon } from './upload'
import { DuotoneVerifiedIcon, type DuotoneIconProps } from './verified'
import { DuotoneWalletIcon } from './wallet'
import { DuotoneWifiIcon } from './wifi'
import { DuotoneXIcon } from './x'

const DUOTONE_ICON_MAP = {
  add: DuotoneAddIcon,
  alerts: DuotoneAlertsIcon,
  back: DuotoneBackIcon,
  battery: DuotoneBatteryIcon,
  camera: DuotoneCameraIcon,
  cart: DuotoneCartIcon,
  cloud: DuotoneCloudIcon,
  compass: DuotoneCompassIcon,
  download: DuotoneDownloadIcon,
  favorite: DuotoneFavoriteIcon,
  featured: DuotoneFeaturedIcon,
  github: DuotoneGithubIcon,
  home: DuotoneHomeIcon,
  info: DuotoneInfoIcon,
  instant: DuotoneInstantIcon,
  key: DuotoneKeyIcon,
  linkedin: DuotoneLinkedinIcon,
  location: DuotoneLocationIcon,
  lock: DuotoneLockIcon,
  messages: DuotoneMessagesIcon,
  moon: DuotoneMoonIcon,
  music: DuotoneMusicIcon,
  next: DuotoneNextIcon,
  phone: DuotonePhoneIcon,
  play: DuotonePlayIcon,
  rain: DuotoneRainIcon,
  remove: DuotoneRemoveIcon,
  secure: DuotoneSecureIcon,
  sun: DuotoneSunIcon,
  tag: DuotoneTagIcon,
  up: DuotoneUpIcon,
  upload: DuotoneUploadIcon,
  verified: DuotoneVerifiedIcon,
  wallet: DuotoneWalletIcon,
  wifi: DuotoneWifiIcon,
  x: DuotoneXIcon,
} satisfies Record<string, ComponentType<DuotoneIconProps>>

export type DuotoneIconName = keyof typeof DUOTONE_ICON_MAP

export function DuotoneIcon({
  color = 'currentColor',
  name,
  size = 24,
}: DuotoneIconProps & {
  name: DuotoneIconName
}) {
  const IconComponent = DUOTONE_ICON_MAP[name]
  return <IconComponent color={color} size={size} />
}
