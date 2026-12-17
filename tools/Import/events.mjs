export const events = [
  { id: 'italy-2024', name: 'Italian Grand Prix', year: 2024, totalLaps: 53, key: 9590 },
  { id: 'britain-2024', name: 'British Grand Prix', year: 2024, totalLaps: 52, key: 9558 },
  { id: 'abu-dhabi-2024', name: 'Abu Dhabi Grand Prix', year: 2024, totalLaps: 58, key: 9662 }
]

// Seeds are local and are not OpenF1 session keys.
// Australia 2025 ran 57 laps. Spa 2026 is 44 laps and São Paulo 2026 is 71.
export const catalog = [
  ...events,
  { id: 'australia-2025', name: 'Australian Grand Prix', year: 2025, totalLaps: 57, seed: 202516 },
  { id: 'belgium-2026', name: 'Belgian Grand Prix', year: 2026, totalLaps: 44, seed: 202610 },
  { id: 'sao-paulo-2026', name: 'São Paulo Grand Prix', year: 2026, totalLaps: 71, seed: 202620 }
]

const car = (number, code, name) => [number, code, name]
const team = (name, color, ...drivers) => [name, color, ...drivers]

const lineups = {
  'italy-2024': [
    team('Ferrari', '#E32638', car(16, 'LEC', 'Charles Leclerc'), car(55, 'SAI', 'Carlos Sainz')),
    team('McLaren', '#FF8700', car(81, 'PIA', 'Oscar Piastri'), car(4, 'NOR', 'Lando Norris')),
    team('Red Bull Racing', '#3974D5', car(1, 'VER', 'Max Verstappen'), car(11, 'PER', 'Sergio Pérez')),
    team('Mercedes', '#00CBB0', car(44, 'HAM', 'Lewis Hamilton'), car(63, 'RUS', 'George Russell')),
    team('Aston Martin', '#008A70', car(14, 'ALO', 'Fernando Alonso'), car(18, 'STR', 'Lance Stroll')),
    team('Alpine', '#F68CC5', car(10, 'GAS', 'Pierre Gasly'), car(31, 'OCO', 'Esteban Ocon')),
    team('Williams', '#449CFF', car(23, 'ALB', 'Alexander Albon'), car(43, 'COL', 'Franco Colapinto')),
    team('RB', '#7886FF', car(22, 'TSU', 'Yuki Tsunoda'), car(3, 'RIC', 'Daniel Ricciardo')),
    team('Haas', '#B6BDC7', car(27, 'HUL', 'Nico Hülkenberg'), car(20, 'MAG', 'Kevin Magnussen')),
    team('Sauber', '#48D84B', car(77, 'BOT', 'Valtteri Bottas'), car(24, 'ZHO', 'Zhou Guanyu'))
  ],
  'australia-2025': [
    team('McLaren', '#FF8700', car(4, 'NOR', 'Lando Norris'), car(81, 'PIA', 'Oscar Piastri')),
    team('Ferrari', '#E32638', car(16, 'LEC', 'Charles Leclerc'), car(44, 'HAM', 'Lewis Hamilton')),
    team('Red Bull Racing', '#3974D5', car(1, 'VER', 'Max Verstappen'), car(30, 'LAW', 'Liam Lawson')),
    team('Mercedes', '#00CBB0', car(63, 'RUS', 'George Russell'), car(12, 'ANT', 'Kimi Antonelli')),
    team('Aston Martin', '#008A70', car(14, 'ALO', 'Fernando Alonso'), car(18, 'STR', 'Lance Stroll')),
    team('Alpine', '#F68CC5', car(10, 'GAS', 'Pierre Gasly'), car(7, 'DOO', 'Jack Doohan')),
    team('Haas', '#B6BDC7', car(31, 'OCO', 'Esteban Ocon'), car(87, 'BEA', 'Oliver Bearman')),
    team('Racing Bulls', '#7886FF', car(22, 'TSU', 'Yuki Tsunoda'), car(6, 'HAD', 'Isack Hadjar')),
    team('Williams', '#449CFF', car(23, 'ALB', 'Alexander Albon'), car(55, 'SAI', 'Carlos Sainz')),
    team('Kick Sauber', '#48D84B', car(27, 'HUL', 'Nico Hülkenberg'), car(5, 'BOR', 'Gabriel Bortoleto'))
  ],
  'belgium-2026': [
    team('Alpine', '#F68CC5', car(10, 'GAS', 'Pierre Gasly'), car(43, 'COL', 'Franco Colapinto')),
    team('Aston Martin', '#008A70', car(14, 'ALO', 'Fernando Alonso'), car(18, 'STR', 'Lance Stroll')),
    team('Williams', '#449CFF', car(23, 'ALB', 'Alexander Albon'), car(55, 'SAI', 'Carlos Sainz')),
    team('Audi', '#BB0A30', car(5, 'BOR', 'Gabriel Bortoleto'), car(27, 'HUL', 'Nico Hülkenberg')),
    team('Cadillac', '#C4A35A', car(11, 'PER', 'Sergio Pérez'), car(77, 'BOT', 'Valtteri Bottas')),
    team('Ferrari', '#E32638', car(16, 'LEC', 'Charles Leclerc'), car(44, 'HAM', 'Lewis Hamilton')),
    team('Haas', '#B6BDC7', car(31, 'OCO', 'Esteban Ocon'), car(87, 'BEA', 'Oliver Bearman')),
    team('McLaren', '#FF8700', car(1, 'NOR', 'Lando Norris'), car(81, 'PIA', 'Oscar Piastri')),
    team('Mercedes', '#00CBB0', car(12, 'ANT', 'Kimi Antonelli'), car(63, 'RUS', 'George Russell')),
    team('Racing Bulls', '#7886FF', car(30, 'LAW', 'Liam Lawson'), car(41, 'LIN', 'Arvid Lindblad')),
    team('Red Bull Racing', '#3974D5', car(3, 'VER', 'Max Verstappen'), car(6, 'HAD', 'Isack Hadjar'))
  ]
}

lineups['britain-2024'] = lineups['italy-2024'].map(entry =>
  entry[0] === 'Williams'
    ? team('Williams', '#449CFF', car(23, 'ALB', 'Alexander Albon'), car(2, 'SAR', 'Logan Sargeant'))
    : entry
)
lineups['abu-dhabi-2024'] = lineups['italy-2024'].map(entry => {
  if (entry[0] === 'Alpine') return team('Alpine', '#F68CC5', car(10, 'GAS', 'Pierre Gasly'), car(61, 'DOO', 'Jack Doohan'))
  if (entry[0] === 'RB') return team('RB', '#7886FF', car(22, 'TSU', 'Yuki Tsunoda'), car(30, 'LAW', 'Liam Lawson'))
  return entry
})
lineups['sao-paulo-2026'] = lineups['belgium-2026'].map(entry =>
  entry[0] === 'Haas'
    ? team('Haas', '#B6BDC7', car(51, 'CAM', 'Rafael Câmara'), car(87, 'BEA', 'Oliver Bearman'))
    : entry
)

export const roster = ({ id }) => {
  const teams = lineups[id]
  if (!teams) throw new Error(`${id}: no roster`)
  return teams.flatMap(([name, color, ...drivers]) =>
    drivers.map(([number, code, driver]) => ({ number, code, name: driver, team: name, color }))
  ).sort((a, b) => priority(a.number) - priority(b.number))
}

export const priority = number => ({ 16: -2, 81: -1 }[number] ?? number)
