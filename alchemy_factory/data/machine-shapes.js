// The shape of each machine, in tiles, turned so belts come in on the left and leave on the right where the machine allows it.
// size: [left to right, front to back, height]. tops: the height of each tile, only where the top is not flat.
// ports: [what, face, x, y, height], counted from 0. Faces: L left, R right, U the back edge, D the front edge, T the top.
// Measured from the files of game build 1.0.4962 by github.com/PheeZz/alchemy-factory-calculator. Not checked in the game.
window.MACHINE_SHAPES = {
  "Advanced Alembic": {"size": [2, 2, 4], "ports": [["in", "L", 0, 0, 0], ["in", "L", 0, 1, 0], ["in pipe", "L", 0, 1, 1], ["out pipe", "R", 1, 1, 1]]},
  "Advanced Assembler": {"size": [3, 3, 4], "ports": [["in", "L", 0, 0, 0], ["in", "L", 0, 1, 0], ["in", "L", 0, 2, 0], ["out", "R", 2, 1, 0], ["in pipe", "L", 0, 1, 1]]},
  "Advanced Athanor": {"size": [3, 3, 5], "ports": [["in", "L", 0, 0, 0], ["in", "L", 0, 1, 0], ["in", "L", 0, 2, 0], ["out", "R", 2, 1, 0], ["out", "R", 2, 0, 0], ["out", "R", 2, 2, 0], ["in pipe", "L", 0, 1, 2]], "tops": [[4, 4, 4], [4, 5, 4], [4, 4, 4]]},
  "Advanced Blender": {"size": [2, 2, 3], "ports": [["in", "L", 0, 0, 0], ["in", "L", 0, 1, 0], ["out", "R", 1, 0, 0], ["in pipe", "L", 0, 0, 1]]},
  "Advanced Shaper": {"size": [5, 5, 6], "ports": [["in", "L", 0, 1, 0], ["in", "L", 0, 0, 0], ["in", "L", 0, 4, 0], ["in", "L", 0, 2, 0], ["in", "L", 0, 3, 0], ["out", "R", 4, 2, 0], ["in pipe", "D", 2, 4, 0], ["in pipe", "U", 2, 0, 0]]},
  "Alembic": {"size": [2, 1, 3], "ports": [["in", "L", 0, 0, 0], ["in pipe", "L", 0, 0, 1], ["out pipe", "R", 1, 0, 1]]},
  "Arcane Processor": {"size": [3, 5, 4], "ports": [["in", "L", 0, 2, 0], ["in", "D", 0, 2, 0], ["in", "U", 0, 2, 0], ["out", "R", 2, 2, 3]], "tops": [[0, 3, 0], [4, 4, 4], [4, 4, 4], [4, 4, 4], [0, 3, 0]]},
  "Arcane Shaper": {"size": [9, 9, 10], "ports": [["in", "L", 0, 0, 0], ["in", "L", 0, 1, 0], ["in", "L", 0, 2, 0], ["in", "L", 0, 3, 0], ["in", "L", 0, 4, 0], ["in", "L", 0, 5, 0], ["in", "L", 0, 6, 0], ["in", "L", 0, 7, 0], ["in", "L", 0, 8, 0], ["out", "R", 8, 4, 0]]},
  "Assembler": {"size": [2, 2, 3], "ports": [["in", "L", 0, 0, 0], ["in", "L", 0, 1, 0], ["out", "R", 1, 0, 0]]},
  "Athanor": {"size": [2, 2, 3], "ports": [["in", "L", 0, 0, 0], ["in", "L", 0, 1, 0], ["out", "R", 1, 0, 0], ["out", "R", 1, 1, 0]]},
  "Blast Furnace": {"size": [6, 7, 3], "ports": [["in", "L", 0, 3, 1]]},
  "Blender": {"size": [2, 1, 2], "ports": [["in", "L", 0, 0, 0], ["out", "R", 1, 0, 0], ["in pipe", "L", 0, 0, 1]]},
  "Brew Barrel": {"size": [4, 5, 8], "ports": [["in pipe", "L", 0, 4, 3], ["in pipe", "L", 0, 2, 3], ["in pipe", "L", 0, 0, 3]]},
  "Cauldron": {"size": [3, 3, 2], "ports": [["in", "U", 1, 0, 1], ["in", "L", 0, 1, 1], ["in", "D", 1, 2, 1], ["out", "R", 2, 1, 1]]},
  "Crucible": {"size": [2, 1, 1], "ports": [["in", "L", 0, 0, 0], ["out", "R", 1, 0, 0]]},
  "Enhanced Grinder": {"size": [3, 1, 1], "ports": [["in", "L", 0, 0, 0], ["out", "R", 2, 0, 0]]},
  "Extractor": {"size": [1, 1, 2], "ports": [["in", "L", 0, 0, 0], ["out pipe", "T", 0, 0, 1]]},
  "Grinder": {"size": [1, 1, 1], "ports": [["in", "L", 0, 0, 0], ["out", "R", 0, 0, 0]]},
  "Iron Smelter": {"size": [3, 3, 3], "ports": [["out", "L", 0, 1, 0], ["in", "L", 0, 1, 3]]},
  "Kiln": {"size": [3, 3, 3], "ports": [["out", "R", 2, 1, 0], ["in", "L", 0, 1, 0]]},
  "Miniature World Tree": {"size": [3, 3, 4], "ports": [["in", "L", 0, 1, 0], ["out", "R", 2, 1, 0]]},
  "Nursery": {"size": [3, 3, 4], "ports": [["in", "L", 0, 1, 0], ["out", "R", 2, 1, 0]]},
  "Paradox Crucible": {"size": [3, 3, 3], "ports": [["in", "L", 0, 1, 1], ["out", "R", 2, 1, 1]]},
  "Processor": {"size": [2, 2, 2], "ports": [["in", "L", 0, 0, 0], ["out", "R", 1, 0, 0]]},
  "Refiner": {"size": [2, 2, 1], "ports": [["in", "L", 0, 0, 0], ["in", "L", 0, 1, 0], ["out", "R", 1, 0, 0]]},
  "Shaper": {"size": [3, 3, 4], "ports": [["in", "L", 0, 0, 0], ["in", "L", 0, 1, 0], ["in", "L", 0, 2, 0], ["out", "U", 1, 0, 0], ["in", "R", 2, 0, 0], ["in", "R", 2, 1, 0], ["in", "R", 2, 2, 0]]},
  "Stackable Crucible": {"size": [3, 1, 1], "ports": [["in", "L", 0, 0, 0], ["out", "R", 2, 0, 0]]},
  "Stone Crusher": {"size": [3, 3, 3], "ports": [["out", "R", 2, 1, 0], ["in", "L", 0, 1, 0]]},
  "Stone Furnace": {"size": [3, 3, 3], "ports": [["in", "L", 0, 1, 1]]},
  "Table Saw": {"size": [4, 3, 3], "ports": [["out", "R", 3, 1, 0], ["in", "L", 0, 1, 0]]},
  "Thermal Extractor": {"size": [2, 1, 2], "ports": [["in", "L", 0, 0, 0], ["out pipe", "T", 0, 0, 1]]},
  "World Tree Nursery": {"size": [9, 9, 10], "ports": [["in", "L", 0, 0, 0], ["in", "L", 0, 1, 0], ["in", "L", 0, 2, 0], ["in", "L", 0, 3, 0], ["in", "L", 0, 4, 0], ["in", "L", 0, 5, 0], ["in", "L", 0, 6, 0], ["in", "L", 0, 7, 0], ["in", "L", 0, 8, 0], ["out", "R", 8, 4, 0]]}
};
