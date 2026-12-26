// What each check stands for, in plain words. `id` matches src/core/checks.js.

export const RULES = [
  { id: 'door', title: 'Front Door', number: '32″ clear', where: 'R311.2', why: 'One hinged door, so that a person in a wheelchair, or a stretcher, can get through. A 36″ door opens about that far.' },
  { id: 'size', title: 'Room Size', number: '70 sq ft, 7′ across', where: 'R304', why: 'Less than that and a room is a closet with a bed in it. Kitchens are let off.' },
  { id: 'light', title: 'Daylight', number: '8% of the floor', where: 'R303.1', why: 'Glass worth 8% of the floor area. Two rooms share their windows when half the wall between them is gone.' },
  { id: 'escape', title: 'A Second Way Out', number: '5 sq ft opening', where: 'R310', why: 'Every bedroom needs a window a firefighter can climb in through: 20″ wide, 24″ high, and no more than 44″ from the floor. Above the ground floor it grows to 5.7 sq ft.' },
  { id: 'hall', title: 'Hall Width', number: '3′', where: 'R311.6', why: 'Two people can pass if one turns sideways, and a sofa can make the corner.' },
  { id: 'toilet', title: 'Room At The Toilet', number: '15″ and 21″', where: 'R307.1', why: '15″ from its middle to anything at the side, and 21″ of clear floor in front.' },
  { id: 'kitchen', title: 'Kitchen Triangle', number: 'Under 26′', where: 'NKBA', why: 'Sink, stove and fridge, with 4′ to 9′ between each pair. Closer is cramped and farther is a hike.' },
  { id: 'privacy', title: 'Privacy', number: 'No shortcuts', where: 'Good sense', why: 'Nobody should cross a bedroom to reach the rest of the house, and a guest should find a bath on their own.' },
];
