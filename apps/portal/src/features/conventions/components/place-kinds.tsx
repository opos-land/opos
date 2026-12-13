import { msg } from '@lingui/core/macro'
import { type MessageDescriptor } from '@lingui/core'
import { type SpotKind, type TravelOptionKind } from '@opos/contract'
import {
  type Icon,
  BikeIcon,
  BuildingIcon,
  BusIcon,
  EntranceIcon,
  FirstAidIcon,
  FoodIcon,
  InfoIcon,
  LocationIcon,
  MetroIcon,
  ParkingIcon,
  RouteIcon,
  SleepIcon,
  TicketIcon,
  TrainIcon,
  TramIcon,
} from '../../../shared/ui'

// What each kind of an edition's map is called and drawn with (docs/specs/0021-edition-map.md,
// T1 and S1).

export const TRAVEL_OPTION_KIND_VIEW: Record<
  TravelOptionKind,
  { label: MessageDescriptor; Icon: Icon }
> = {
  metro: { label: msg({ message: 'Metro', context: 'a travel option' }), Icon: MetroIcon },
  tram: { label: msg({ message: 'Tram', context: 'a travel option' }), Icon: TramIcon },
  bus: { label: msg({ message: 'Bus', context: 'a travel option' }), Icon: BusIcon },
  train: { label: msg({ message: 'Train', context: 'a travel option' }), Icon: TrainIcon },
  'car-park': {
    label: msg({ message: 'Car park', context: 'a travel option' }),
    Icon: ParkingIcon,
  },
  'bike-racks': {
    label: msg({ message: 'Bike racks', context: 'a travel option' }),
    Icon: BikeIcon,
  },
  route: { label: msg({ message: 'Route', context: 'a travel option' }), Icon: RouteIcon },
}

export const SPOT_KIND_VIEW: Record<SpotKind, { label: MessageDescriptor; Icon: Icon }> = {
  entrance: { label: msg({ message: 'Entrance', context: 'a spot' }), Icon: EntranceIcon },
  'ticket-desk': { label: msg({ message: 'Ticket desk', context: 'a spot' }), Icon: TicketIcon },
  information: { label: msg({ message: 'Information', context: 'a spot' }), Icon: InfoIcon },
  building: { label: msg({ message: 'Building', context: 'a spot' }), Icon: BuildingIcon },
  'sleeping-room': {
    label: msg({ message: 'Sleeping room', context: 'a spot' }),
    Icon: SleepIcon,
  },
  food: { label: msg({ message: 'Food', context: 'a spot' }), Icon: FoodIcon },
  'first-aid': { label: msg({ message: 'First aid', context: 'a spot' }), Icon: FirstAidIcon },
  other: { label: msg({ message: 'Other', context: 'a spot' }), Icon: LocationIcon },
}
