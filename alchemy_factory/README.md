# Alchemy Factory planner

Plans a factory for one or more final items: machine counts, belts, and which belt goes where.

## Open it
Double-click `index.html`. It needs no install, account or internet connection.

## Put it on a website
Upload this whole folder and link to its `index.html`. Any host that serves plain files works.
The live copy is the `alchemy_factory` folder of the mwhittaker1/my_website repository, at mickeywhittaker.com/alchemy_factory/.

## Use it on a phone
Open it from your website. The page switches to a phone layout on narrow screens. A phone usually can't open the unzipped folder.

## Share it
Send the zip, or a link to your website. To share one plan, use "Share or open" in the planner.
Plans are saved in each person's own browser, so changes are shared by sending a new link or file.

## Update the game data
Everything about the game is in `data/game-data.js`: recipes, machines, ports, belt and speed formulas.
Edit that file, change `gameVersion`, and reload. No other file needs to change.

## Change an item's color
Tick "Item colors" above the diagram or the layout guide to use them. The colors are in `data/item-colors.js`, one per item.
They are matched by eye to the item icons.

## Item icons
The pictures are in `icons/` and listed in `data/item-icons.js`. An item without one just shows its name.
They come from alchemyfactoryrecipes.com. Mick was told on the community Discord that they can be used. Keep the credit.

## Sections
The Sections view draws each step as blocks to build, to scale, with every belt on its own height. Running belts between blocks is left to you.
`sections.js` cuts a step where no belt or furnace reaches the next machine, then puts each belt on the lowest height that is clear.
Machine shapes and port positions are in `data/machine-shapes.js`.
- Seen in Mick's build: a belt crosses another one level up, each change of height needs a lift, and a lift fills one tile. A lift can feed a port directly.
- A plain splitter is the one tile where the belt divides. Filter and priority splitters are 2×2, cost more and can back up, so
  layouts use a filter only where two products share one output. Its port positions are a guess. Priority splitters are never used.
- Sections have no spare rows.
- Every belt meets the edge of a section on the floor, so sections join at the same height.
- "Stacks well" and "Stacks poorly" come from shape, and from the game's own descriptions: Crucibles, Kilns, Alembics and Iron Smelters
  "can only be built on a furnace", and a Stackable Crucible "transfers heat to the device above it".
- Supports under raised belts are not drawn.
- A step on furnaces can offer an efficient layout as well (`efficient` in `sections.js`). The simple layout stays the default, and the choice
  is saved with the plan. A block is one furnace with two rows back to back: inputs from the outside, products out through the channel
  between them, the furnace turned a quarter if that fits more. It is offered only where it saves furnaces, for machines that make one
  product and take every input on one face. So not for Athanors or Cauldrons. Nothing has to hang over the edge of a furnace.

## Where the data comes from
The recipes come from a community dataset
(github.com/alchemyfactorytools/alchemyfactorytools.github.io, which credits starfi5h/AlchemyFactoryCalculator).
Furnace slots come from the same dataset. Port counts and sizes come from alchemyfactoryrecipes.com. Machine shapes and port positions come from github.com/PheeZz/alchemy-factory-calculator, which read them from the game's files. That project
states no licence. The planner credits all four at the bottom of its controls; keep that credit.
Mick asked on a community Discord, and the owner of the community site and its GitHub project said reuse was fine.
That was an informal yes, not a written licence.
None of the recipe, heat or speed numbers have been checked in the game.

## What it assumes
- A machine can take the same item on two of its belt ports (confirmed in the game).
- A splitter shares its belt equally, two or three ways, until a branch backs up. Groups of machines on one belt are
  sized 2, 3, 4, 6, 8, 9, 12 and so on, so every machine gets the same share. A few machines may be added for this.
- Uneven splits that remain are listed as warnings, fuel and fertilizer belts included.
- Heated machines stand on Stone Furnaces (9 slots) or Blast Furnaces (42 slots). Each furnace takes fuel on one belt, and an idle
  furnace burns nothing. Machines are never split across two furnaces. On a Blast Furnace only slots are counted, so check
  that the shapes fit. Steam Boilers and Steam Heating Pads are left out.
- No source gives the heating slots of a Cauldron, so the plan puts one on each Stone Furnace.
- Nurseries take fertilizer on their belt input, and seeds are planted once.
- "Use material from this build" looks for fuel or fertilizer among what the build makes, up to three steps away. It is marked
  inefficient when it adds over half again as many machines (and at least 6) or eats over half of its own output, and complex
  when it needs three new steps or leaves three uneven belts.
- Every belt carries one item. Where a machine has one belt output for several products, filters (2×2) sit at the machine.
  The default recipes avoid this wherever another automated recipe exists, and the plan says when it cannot be avoided.
- Where a machine has a belt output for each product, each output carries only one of them.
- Coins travel in stacks of 50.
- By-products are used up before anything new is made.
- Catalysts in the Advanced Athanor, Wagons, Catapults and Cargo Lifts are left out.

## Files
`engine.js` does the arithmetic, `diagram.js` draws, `hookups.js` writes the instructions, `sections.js` and `section-view.js` make the
Sections view, `app.js` runs the page.
Tests: `node --test test/`

Fonts: Alegreya and Alegreya Sans, SIL Open Font License (see `fonts/`).
