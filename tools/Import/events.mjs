export const events = [
  { id: 'italy-2024', name: 'Italian Grand Prix', year: 2024, totalLaps: 53, key: 9590 },
  { id: 'britain-2024', name: 'British Grand Prix', year: 2024, totalLaps: 52, key: 9558 },
  { id: 'abu-dhabi-2024', name: 'Abu Dhabi Grand Prix', year: 2024, totalLaps: 58, key: 9662 }
]

export const roster = ({ id }) => {
  const britain = id === 'britain-2024'
  const finale = id === 'abu-dhabi-2024'
  const teams = [
    ['Ferrari', '#E32638', [16, 'LEC', 'Charles Leclerc'], [55, 'SAI', 'Carlos Sainz']],
    ['McLaren', '#FF8700', [81, 'PIA', 'Oscar Piastri'], [4, 'NOR', 'Lando Norris']],
    ['Red Bull Racing', '#3974D5', [1, 'VER', 'Max Verstappen'], [11, 'PER', 'Sergio Pérez']],
    ['Mercedes', '#00CBB0', [44, 'HAM', 'Lewis Hamilton'], [63, 'RUS', 'George Russell']],
    ['Aston Martin', '#008A70', [14, 'ALO', 'Fernando Alonso'], [18, 'STR', 'Lance Stroll']],
    ['Alpine', '#F68CC5', [10, 'GAS', 'Pierre Gasly'], finale ? [61, 'DOO', 'Jack Doohan'] : [31, 'OCO', 'Esteban Ocon']],
    ['Williams', '#449CFF', [23, 'ALB', 'Alexander Albon'], britain ? [2, 'SAR', 'Logan Sargeant'] : [43, 'COL', 'Franco Colapinto']],
    ['RB', '#7886FF', [22, 'TSU', 'Yuki Tsunoda'], finale ? [30, 'LAW', 'Liam Lawson'] : [3, 'RIC', 'Daniel Ricciardo']],
    ['Haas', '#B6BDC7', [27, 'HUL', 'Nico Hülkenberg'], [20, 'MAG', 'Kevin Magnussen']],
    ['Sauber', '#48D84B', [77, 'BOT', 'Valtteri Bottas'], [24, 'ZHO', 'Zhou Guanyu']]
  ]
  return teams.flatMap(([team, color, ...drivers]) =>
    drivers.map(([number, code, name]) => ({ number, code, name, team, color }))
  ).sort((a, b) => priority(a.number) - priority(b.number))
}

export const priority = number => ({ 16: -2, 81: -1 }[number] ?? number)
