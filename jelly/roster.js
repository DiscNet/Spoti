// Icon index, original prefab name, cooldown (seconds). AbilityIcons #2075.
// Slot 14 rolls a new loadout at round start, 17 is the empty cell.
export const ABILITIES = Object.freeze({
  14:['Random',0],3:['Dash',4],4:['Grenade',2.25],16:['Bow',2.5],7:['Engine',3.5],
  10:['Blink gun',2.5],11:['Gust',5],26:['Growth ray',2.5],2:['Rock',2],24:['Missile',4],
  15:['Spike',3],8:['Time stop',3],19:['Smoke',3],21:['Platform',6],13:['Revival',10],
  5:['Roll',3.5],27:['Shrink ray',2.5],25:['Black hole',4.5],22:['Invisibility',2],
  23:['Meteor',4],6:['Throw',1],9:['Push',1],1:['Tesla coil',1],12:['Mine',4.5],
  29:['Teleport',3],30:['Drill',4],33:['Grappling hook',3],34:['Beam',5.5],
  36:['Duplicator',4],18:['Magnet gun',5]
});
export const allowedAbility=id=>Number.isInteger(id)&&Object.hasOwn(ABILITIES,id);
export const ACTIONS=Object.freeze([1,2,4,5,6,7,8,10,11,12,13,19,22,23,27,30,33,34,36]);
