import apartment from '@material-symbols/svg-400/rounded/apartment.svg?raw'
import archive from '@material-symbols/svg-400/rounded/archive.svg?raw'
import arrowCircleRight from '@material-symbols/svg-400/rounded/arrow_circle_right.svg?raw'
import check from '@material-symbols/svg-400/rounded/check.svg?raw'
import checkCircle from '@material-symbols/svg-400/rounded/check_circle.svg?raw'
import chevronLeft from '@material-symbols/svg-400/rounded/chevron_left.svg?raw'
import chevronRight from '@material-symbols/svg-400/rounded/chevron_right.svg?raw'
import confirmationNumber from '@material-symbols/svg-400/rounded/confirmation_number.svg?raw'
import directionsBike from '@material-symbols/svg-400/rounded/directions_bike.svg?raw'
import directionsBus from '@material-symbols/svg-400/rounded/directions_bus.svg?raw'
import directionsWalk from '@material-symbols/svg-400/rounded/directions_walk.svg?raw'
import doorOpen from '@material-symbols/svg-400/rounded/door_open.svg?raw'
import eventUpcoming from '@material-symbols/svg-400/rounded/event_upcoming.svg?raw'
import hotel from '@material-symbols/svg-400/rounded/hotel.svg?raw'
import info from '@material-symbols/svg-400/rounded/info.svg?raw'
import localParking from '@material-symbols/svg-400/rounded/local_parking.svg?raw'
import locationOn from '@material-symbols/svg-400/rounded/location_on.svg?raw'
import medicalServices from '@material-symbols/svg-400/rounded/medical_services.svg?raw'
import nearMe from '@material-symbols/svg-400/rounded/near_me.svg?raw'
import person from '@material-symbols/svg-400/rounded/person.svg?raw'
import report from '@material-symbols/svg-400/rounded/report.svg?raw'
import restaurant from '@material-symbols/svg-400/rounded/restaurant.svg?raw'
import route from '@material-symbols/svg-400/rounded/route.svg?raw'
import schedule from '@material-symbols/svg-400/rounded/schedule.svg?raw'
import subway from '@material-symbols/svg-400/rounded/subway.svg?raw'
import today from '@material-symbols/svg-400/rounded/today.svg?raw'
import train from '@material-symbols/svg-400/rounded/train.svg?raw'
import tram from '@material-symbols/svg-400/rounded/tram.svg?raw'
import warning from '@material-symbols/svg-400/rounded/warning.svg?raw'
import { cn } from 'cn'
import type { ComponentProps } from 'react'

/** An icon of a screen: drawn in the current color, hidden from a screen reader. */
export type Icon = (props: ComponentProps<'svg'>) => React.JSX.Element

/**
 * An icon of Material Symbols (Rounded, weight 400), the set the designer's brief draws with,
 * from the set's own files (Apache-2.0, google/material-design-icons): the paths of a symbol's
 * SVG, on its 960-unit grid. 16 px unless the caller sizes it.
 */
function symbol(svg: string): Icon {
  const paths = [...svg.matchAll(/\bd="([^"]+)"/g)].map(([, d]) => d!)
  return function MaterialSymbol({ className, ...props }) {
    return (
      <svg
        viewBox="0 -960 960 960"
        fill="currentColor"
        aria-hidden="true"
        className={cn('size-4 shrink-0', className)}
        {...props}
      >
        {paths.map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
    )
  }
}

export const ArchiveIcon = symbol(archive)
export const ArrowRightIcon = symbol(arrowCircleRight)
export const BuildingIcon = symbol(apartment)
export const CheckIcon = symbol(check)
export const DoneIcon = symbol(checkCircle)
export const BackIcon = symbol(chevronLeft)
export const ExpandIcon = symbol(chevronRight)
export const TicketIcon = symbol(confirmationNumber)
export const BikeIcon = symbol(directionsBike)
export const BusIcon = symbol(directionsBus)
export const WalkIcon = symbol(directionsWalk)
export const EntranceIcon = symbol(doorOpen)
export const UpcomingIcon = symbol(eventUpcoming)
export const SleepIcon = symbol(hotel)
export const InfoIcon = symbol(info)
export const ParkingIcon = symbol(localParking)
export const LocationIcon = symbol(locationOn)
export const FirstAidIcon = symbol(medicalServices)
export const NavigateIcon = symbol(nearMe)
export const PersonIcon = symbol(person)
export const CautionIcon = symbol(report)
export const FoodIcon = symbol(restaurant)
export const RouteIcon = symbol(route)
export const TimeIcon = symbol(schedule)
export const MetroIcon = symbol(subway)
export const DateIcon = symbol(today)
export const TrainIcon = symbol(train)
export const TramIcon = symbol(tram)
export const WarningIcon = symbol(warning)
