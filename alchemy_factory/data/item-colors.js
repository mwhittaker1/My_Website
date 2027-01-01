// One color per item, used when "Item colors" is ticked. To change one, edit its code here.
// These are picked from what each item is, not read from the game. The page lightens or darkens them to stay readable.
window.ITEM_COLORS = {
  // wood and plants
  "Logs": "#8a5a33", "Rotten Log": "#6b5b3a", "Plank": "#c08a4e", "Large Wooden Gear": "#a8733c", "Small Wooden Gear": "#b98046", "Wooden Pulley": "#9c6a3a", "Wagon": "#94592b",
  "Flax": "#7f9fd6", "Flax Seeds": "#a67c45", "Flax Fiber": "#d3bf8a", "Linen Thread": "#dccb9e", "Linen Rope": "#c9b27a", "Linen": "#e6dbbd", "Bandage": "#f0e6d2", "Linseed Oil": "#d9a826",
  "Sage": "#6fa05a", "Sage Seeds": "#8c9a52", "Sage Powder": "#93bd7c", "Redcurrant": "#d42a3c", "Redcurrant Seeds": "#b0564f", "Chamomile": "#f2d544", "Chamomile Seeds": "#c2ad5c", "Chamomile Powder": "#f0de86",
  "Lavender": "#9a7fd1", "Lavender Seeds": "#8b7a9e", "Lavender Essential Oil": "#b79ae6", "Gentian": "#3f5fd0", "Gentian Seeds": "#6f7aa6", "Gentian Nectar": "#6d86ec", "Gentian Mixture": "#5570b8", "Gentian Powder": "#8799e3",
  "World Tree Seed": "#7d8f3a", "World Tree Leaf": "#3fae5a", "World Tree Core": "#9fd05a", "Gloom Fungus": "#7a5a8c", "Gloom Spores": "#9b7fab", "Yeast Powder": "#dcc79a", "Plant Ash": "#a8a49a",
  // fuel, soil and stone
  "Charcoal": "#3b3735", "Charcoal Powder": "#55504d", "Coal Ore": "#45464d", "Coal": "#2e2f36", "Coke": "#5d6068", "Coke Powder": "#747881", "Black Powder": "#4a4148", "Basic Fertilizer": "#8a6b2e", "Advanced Fertilizer": "#6f8a2e",
  "Limestone": "#cfc7ae", "Stone": "#8f9296", "Marble": "#e4e3e6", "Mortar": "#a9a39c", "Quicklime": "#ece8dc", "Quicklime Powder": "#f3f0e6", "Limewater": "#cfe3dc", "Sand": "#e0bd72", "Clay": "#c0704a", "Clay Powder": "#d29474", "Brick": "#b5402c", "Glass": "#8fd3f0",
  "Rock Salt": "#eab9ae", "Salt": "#f6f4f2", "Brine": "#8fc4c9", "Sulfur": "#e8d21d", "Sulfur Powder": "#efe05c", "Sulfuric Acid": "#c6d42a", "Volcanic Ash": "#6e6468", "Meteorite": "#6a5068", "Obsidian": "#3a2d4a",
  // metal and money
  "Iron Ore": "#9a6a58", "Iron Sand": "#7a6f70", "Iron Ingot": "#9aa0a8", "Iron Nails": "#8a9099", "Steel Ingot": "#8ea6bd", "Steel Gear": "#7c95ad", "Pyrite Ore": "#c2a548", "Bronze Ingot": "#b07a35", "Bronze Rivet": "#9c6b2c",
  "Impure Copper Powder": "#a8674a", "Copper Powder": "#cf7748", "Copper Ingot": "#d9733c", "Copper Bearing": "#c26634", "Copper Coin": "#d98250", "Malachite": "#1f9a6c",
  "Crude Silver Powder": "#a5a6ad", "Impure Silver Powder": "#b4b7bf", "Silver Powder": "#c9cdd6", "Silver Ingot": "#d3d8e0", "Silver Coin": "#c3cad6", "Silver Amulet": "#cdd6e8", "Quicksilver": "#b3c1cc",
  "Crude Gold Dust": "#b8923a", "Impure Gold Dust": "#cba03a", "Gold Dust": "#e6b422", "Pure Gold Dust": "#f6c61c", "Gold Ingot": "#f2b90f", "Gold Coin": "#f5c32c", "Crown": "#f0b400", "Pocket Watch": "#cfa04a", "Clockwork Bird": "#c48f3c",
  // crystals and gems
  "Quartz Ore": "#d9c9dc", "Crude Shard": "#9fb0b8", "Broken Shard": "#a7bfcc", "Dull Shard": "#8fa4b5", "Shattered Crystal": "#9cc9e0", "Crude Crystal": "#86bfe0", "Polished Crystal": "#7fd0f2", "Adamant": "#57a8a8", "Diamond": "#b9ecf7", "Perfect Diamond": "#d8f6fd",
  "Ruby": "#d81b4a", "Sapphire": "#2458d8", "Emerald": "#12a85a", "Turquoise": "#2cc4b8", "Topaz": "#f09a1e", "Lapis Lazuli": "#2b4aa8",
  // potions, drinks and oils
  "Healing Potion": "#35b055", "Vitality Potion": "#e0402f", "Transformation Potion": "#a04fd0", "Growth Potion": "#8ccb2e", "Blast Potion": "#f0701c", "Panacea Potion": "#1fc49a",
  "Fruit Wine": "#a82450", "Brandy": "#c4701e", "Aqua Vitae": "#a5dff0", "Whispering Fields": "#b5c95a", "Strange Tide": "#2f9fb5", "Lavender Dream": "#a77fe0", "World Tree Vintage": "#5fa53c", "Alchemist's Sigh": "#c58fb8", "Fairy Tear": "#f2a6d4", "Moon Tear": "#a9bdf2",
  "Soap": "#f1e3c4", "Soap Powder": "#f5ecd8", "Perfumed Soap": "#e6a9cf", "Perfumed Soap Powder": "#efc4de", "Moonlit Soap": "#b6c4f0",
  // magic and relics
  "Unstable Catalyst": "#e0588f", "Fertile Catalyst": "#7fb83a", "Resonant Catalyst": "#4f8fe0", "Eternal Catalyst": "#e8c860", "Philosopher's Stone": "#c4122e", "Oblivion Essence": "#5b3a86", "Vitality Essence": "#f0564a", "Star Dust": "#f5e58a", "Fairy Dust": "#f5b3e0",
  "Jupiter": "#c98f5a", "Saturn": "#d8bd7a", "Mars": "#cc4a2a", "Venus": "#e59a6a", "Mercury": "#a3a8ad", "Luna": "#ccd4ea", "Sol": "#f9b21a",
  "Portal Sigil": "#7a5be0", "Grand Portal Sigil": "#9a4cf0", "Gelatinous Gridlock": "#5fd08a"
};
