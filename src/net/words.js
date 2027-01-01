// What strangers see of each other: nicknames from a fixed list and a handful of set phrases. No free text.
export const FIRST = ['Dusty', 'Rusty', 'Lucky', 'Sandy', 'Sunny', 'Speedy', 'Silent', 'Brave', 'Sleepy', 'Wild', 'Lone', 'Swift', 'Cosmic', 'Copper', 'Iron', 'Midnight', 'Thirsty', 'Turbo', 'Electric', 'Golden', 'Hungry', 'Grumpy', 'Mighty', 'Lost'];
export const LAST = ['Coyote', 'Cactus', 'Hawk', 'Lizard', 'Scorpion', 'Buffalo', 'Rattler', 'Vulture', 'Armadillo', 'Mustang', 'Roadrunner', 'Tumbleweed', 'Jackrabbit', 'Bandit', 'Ranger', 'Trucker', 'Mechanic', 'Cowboy', 'Drifter', 'Saucer', 'Hubcap', 'Piston', 'Jerky', 'Wrench'];
export const PHRASES = ['Hi!', 'Get in the car!', 'Wait for me!', 'I need help!', 'We need fuel', 'Stop here', 'Zombies behind us!', 'Thanks!', 'Follow me', 'Good game!'];
export const roll = () => `${Math.floor(Math.random() * FIRST.length)}-${Math.floor(Math.random() * LAST.length)}`;
export const nickname = s => { const [a, b] = String(s).split('-'); return `${FIRST[(a | 0) % FIRST.length] || FIRST[0]} ${LAST[(b | 0) % LAST.length] || LAST[0]}`; };
