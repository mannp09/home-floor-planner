// Kinds of room. `living` rooms are what the code calls habitable: they need size and daylight.

export const ROOMS = {
  living: { name: 'Living Room', floor: 'oak', living: true },
  kitchen: { name: 'Kitchen', floor: 'oak', living: true, kitchen: true },
  dining: { name: 'Dining Room', floor: 'oak', living: true },
  bedroom: { name: 'Bedroom', floor: 'oak', living: true, sleeping: true },
  studio: { name: 'Studio', floor: 'oak', living: true, sleeping: true },
  office: { name: 'Office', floor: 'oak', living: true },
  bath: { name: 'Bath', floor: 'tile' },
  hall: { name: 'Hall', floor: 'oak', hall: true },
  entry: { name: 'Entry', floor: 'stone', hall: true },
  closet: { name: 'Closet', floor: 'oak', closet: true },
  laundry: { name: 'Laundry', floor: 'tile' },
  flex: { name: 'New Room', floor: 'oak', living: true },
};
