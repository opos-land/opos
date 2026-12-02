import { msg } from '@lingui/core/macro'
import { type MessageDescriptor } from '@lingui/core'
import { type SpotKind, type TravelOptionKind } from '@opos/contract'
import {
  BedDouble,
  Bike,
  Building2,
  Bus,
  Cross,
  DoorOpen,
  Info,
  type LucideIcon,
  MapPin,
  Route,
  SquareParking,
  Ticket,
  TrainFront,
  TrainFrontTunnel,
  TramFront,
  Utensils,
} from 'lucide-react'

// What each kind of an edition's map is called and drawn with (docs/specs/0021-edition-map.md,
// T1 and S1).

export const TRAVEL_OPTION_KIND_VIEW: Record<
  TravelOptionKind,
  { label: MessageDescriptor; Icon: LucideIcon }
> = {
  metro: { label: msg({ message: 'Metro', context: 'a travel option' }), Icon: TrainFrontTunnel },
  tram: { label: msg({ message: 'Tram', context: 'a travel option' }), Icon: TramFront },
  bus: { label: msg({ message: 'Bus', context: 'a travel option' }), Icon: Bus },
  train: { label: msg({ message: 'Train', context: 'a travel option' }), Icon: TrainFront },
  'car-park': {
    label: msg({ message: 'Car park', context: 'a travel option' }),
    Icon: SquareParking,
  },
  'bike-racks': {
    label: msg({ message: 'Bike racks', context: 'a travel option' }),
    Icon: Bike,
  },
  route: { label: msg({ message: 'Route', context: 'a travel option' }), Icon: Route },
}

export const SPOT_KIND_VIEW: Record<SpotKind, { label: MessageDescriptor; Icon: LucideIcon }> = {
  entrance: { label: msg({ message: 'Entrance', context: 'a spot' }), Icon: DoorOpen },
  'ticket-desk': { label: msg({ message: 'Ticket desk', context: 'a spot' }), Icon: Ticket },
  information: { label: msg({ message: 'Information', context: 'a spot' }), Icon: Info },
  building: { label: msg({ message: 'Building', context: 'a spot' }), Icon: Building2 },
  'sleeping-room': {
    label: msg({ message: 'Sleeping room', context: 'a spot' }),
    Icon: BedDouble,
  },
  food: { label: msg({ message: 'Food', context: 'a spot' }), Icon: Utensils },
  'first-aid': { label: msg({ message: 'First aid', context: 'a spot' }), Icon: Cross },
  other: { label: msg({ message: 'Other', context: 'a spot' }), Icon: MapPin },
}
