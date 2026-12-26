# Home Floor Planner

**Draw a home, raise the walls, follow the sun through it, and walk inside.** Change the plan at any point and everything else keeps up. Ten checks look at it the way an architect would.

### [Open The Home Floor Planner](https://mannp09.github.io/home-floor-planner/)

![A furnished two bedroom home as a model with its walls cut at four feet, sun falling across the living room floor, and a list of ten passed checks beside it](preview.png)

## What You Can Do

- **Draw it.** Drag any wall, in the plan or the model, and the rooms on both sides resize together. Add rooms, split them, and put in doors, windows and glass doors. Every move can be undone.
- **See it four ways.** A plan with dimensions, a model you can cut at any height, the finished house, and a walk through it at eye level, with a tour that visits every room.
- **Follow the sun.** Pick a month, a city and which way is north, then play the day. Each room says how many hours of direct sun it gets.
- **Check it.** Front door, reachable rooms, room size, hall width, daylight, bedroom escape, privacy, furniture, space at the toilet, and the kitchen triangle. Tap a red check to see where the problem is.
- **Take a job.** Four challenges: fix a house with seven failing checks, bring December sun into a gloomy living room, fit a life into 300 square feet, and find space for a third bedroom.
- **Keep it.** Your plan is saved in your browser. Copy a link that holds the whole plan, or save the drawing as an SVG on white paper.

Five homes to start from, in feet or meters.

## How It Works

**The rooms are the only thing stored.** A room is a rectangle. Walls are not saved anywhere: they are worked out from where rooms touch each other and where they touch nothing. That is why a wall can never have a gap in it, and why dragging one is just resizing the rooms that share it.

**Doors and windows belong to a line, not to a wall.** When a wall moves, they ride along. When a wall gets too short, they shrink or slide until they fit.

**Walking uses a 3 inch grid.** Every square that an 18 inch wide person could stand on is open. Distances spread from the front door across the grid, so "every room can be reached" is really tested, around the furniture and through the doorways. The tour takes the shortest path and then straightens it.

**The sun is astronomy.** Its height and direction come from the date, the hour and the latitude. For sun hours, the page steps through the day and asks for each window whether light passes through it and lands in the room, or is blocked by another wing of the house.

**Light indoors is worked out from the room.** Every wall and floor knows which room it faces, so corners darken, a room gets as much sky as it has glass, and no light leaks through a wall.

The 3D uses [Three.js](https://threejs.org/), the only dependency, kept in `vendor/`.

## Where The Rules Come From

| Check | Rule | From |
|---|---|---|
| Front door | A hinged door, 32″ clear, about what a 36″ door gives | IRC R311.2 |
| Room size | 70 sq ft, 7′ across | IRC R304 |
| Hall width | 3′ | IRC R311.6 |
| Daylight | Glass worth 8% of the floor | IRC R303.1 |
| Bedroom escape | 5 sq ft opening on the ground floor (5.7 above it), 20″ wide, 24″ high, 44″ from the floor at most | IRC R310 |
| Toilet | 15″ to each side, 21″ in front | IRC R307.1 |
| Kitchen triangle | 26′ around at most, 4′ to 9′ a side | NKBA guideline |

The International Residential Code is a model that most US states start from and then change. This page checks a few of its rules and leaves out many: ceiling height, stairs, structure, plumbing, wiring, smoke alarms and energy. Window openings are taken as the window less 4″ of frame each way. **It is a way to learn, not a permit set.** Use a licensed professional to build.

It also leaves out second floors, angled walls, trees and neighbors.

## The Tests

```sh
npm test
```

They cover walls and openings through random edits, the sun against known solstice and equinox angles, the grid against plain Dijkstra, links that survive a round trip, a walker who takes 4,000 random steps and never enters a wall, every outside wall pushed out on all four sides, every check failing when it should, and a worked solution for all four challenges.

## Run It

```sh
git clone https://github.com/mannp09/home-floor-planner.git
cd home-floor-planner
npx serve .
```

There is no build step.

## License

[MIT](LICENSE) © Mann Patel. [three.js](https://threejs.org) is under the [MIT License](vendor/three/LICENSE). The Manrope typeface is under the [SIL Open Font License](fonts/OFL.txt).
