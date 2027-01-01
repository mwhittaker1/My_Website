// One color per item, used when "Item colors" is ticked. To change one, edit its code here.
// Each is matched by eye to the item's in-game icon (see icons/). The page lightens or darkens them to stay readable.
window.ITEM_COLORS = {
  // wood and plants
  "Logs": "#8a5a33", "Rotten Log": "#5f8a4a", "Plank": "#a08a5e", "Large Wooden Gear": "#c98f5e", "Small Wooden Gear": "#c99a80", "Wooden Pulley": "#8f5a3a", "Wagon": "#7f8796",
  "Flax": "#9a9352", "Flax Seeds": "#bfae7c", "Flax Fiber": "#b3925c", "Linen Thread": "#9f9076", "Linen Rope": "#c2a673", "Linen": "#a8935c", "Bandage": "#cba772", "Linseed Oil": "#dccb74",
  "Sage": "#5f9a52", "Sage Seeds": "#22a866", "Sage Powder": "#3f9a34", "Redcurrant": "#c0203c", "Redcurrant Seeds": "#b8405c", "Chamomile": "#eef0c0", "Chamomile Seeds": "#cfd65c", "Chamomile Powder": "#c8e07a",
  "Lavender": "#8a6fd0", "Lavender Seeds": "#a568c0", "Lavender Essential Oil": "#a95cd8", "Gentian": "#4a55d0", "Gentian Seeds": "#6a5fd0", "Gentian Nectar": "#3a6cc0", "Gentian Mixture": "#4f62b8", "Gentian Powder": "#4f4fc0",
  "World Tree Seed": "#5f9a68", "World Tree Leaf": "#3f9a58", "World Tree Core": "#b0507a", "Gloom Fungus": "#d8506e", "Gloom Spores": "#cf8a8a", "Yeast Powder": "#a9a28c", "Plant Ash": "#9aa3a8",
  // fuel, soil and stone
  "Charcoal": "#3f4a56", "Charcoal Powder": "#33414c", "Coal Ore": "#44464c", "Coal": "#303846", "Coke": "#5a6272", "Coke Powder": "#525a68", "Black Powder": "#3a3634", "Basic Fertilizer": "#a8963c", "Advanced Fertilizer": "#94755a",
  "Limestone": "#9aa4b8", "Stone": "#8b9298", "Marble": "#d8d6d0", "Mortar": "#a3b0ba", "Quicklime": "#b4c0cc", "Quicklime Powder": "#c9c9cc", "Limewater": "#b9bcc0", "Sand": "#dcc47c", "Clay": "#a87258", "Clay Powder": "#8a5f4c", "Brick": "#b8643f", "Glass": "#7fb8ea",
  "Rock Salt": "#b5a3ac", "Salt": "#dcdcdc", "Brine": "#8fd8dc", "Sulfur": "#d9c04a", "Sulfur Powder": "#c4dc1c", "Sulfuric Acid": "#d8c010", "Volcanic Ash": "#4a4448", "Meteorite": "#4f5054", "Obsidian": "#2e3a40",
  // metal and money
  "Iron Ore": "#8f969c", "Iron Sand": "#6a7079", "Iron Ingot": "#8793a0", "Iron Nails": "#7c838c", "Steel Ingot": "#a9bcc4", "Steel Gear": "#92a6b8", "Pyrite Ore": "#c09a3a", "Bronze Ingot": "#7d7038", "Bronze Rivet": "#756838",
  "Impure Copper Powder": "#c07f50", "Copper Powder": "#b97c4c", "Copper Ingot": "#dc8a54", "Copper Bearing": "#b87a5c", "Copper Coin": "#b98a68", "Malachite": "#1f9a72",
  "Crude Silver Powder": "#b4bac2", "Impure Silver Powder": "#c2c5ca", "Silver Powder": "#cfd1d4", "Silver Ingot": "#c4d2dc", "Silver Coin": "#aab6c6", "Silver Amulet": "#b4b9d6", "Quicksilver": "#c4c4d2",
  "Crude Gold Dust": "#e8c42c", "Impure Gold Dust": "#e6c832", "Gold Dust": "#e9c93a", "Pure Gold Dust": "#e0a01c", "Gold Ingot": "#fcc41c", "Gold Coin": "#e8c030", "Crown": "#d8b84a", "Pocket Watch": "#a8946a", "Clockwork Bird": "#b0904c",
  // crystals and gems
  "Quartz Ore": "#b88088", "Crude Shard": "#8a6a66", "Broken Shard": "#b08a88", "Dull Shard": "#c08a8a", "Shattered Crystal": "#d89a98", "Crude Crystal": "#dfa3a0", "Polished Crystal": "#d8969c", "Adamant": "#9a6cc8", "Diamond": "#b87ce0", "Perfect Diamond": "#b48ad8",
  "Ruby": "#c02436", "Sapphire": "#4440e0", "Emerald": "#3cc04c", "Turquoise": "#5fbcc4", "Topaz": "#cdb43c", "Lapis Lazuli": "#3c74d4",
  // potions, drinks and oils
  "Healing Potion": "#14c84c", "Vitality Potion": "#e0d832", "Transformation Potion": "#2346dc", "Growth Potion": "#ff9a14", "Blast Potion": "#9a4020", "Panacea Potion": "#8fd8cc",
  "Fruit Wine": "#941414", "Brandy": "#70500c", "Aqua Vitae": "#3a60ff", "Whispering Fields": "#a89a10", "Strange Tide": "#1f86a8", "Lavender Dream": "#8c1cb0", "World Tree Vintage": "#1f9040", "Alchemist's Sigh": "#d8d0c8", "Fairy Tear": "#3cc8a8", "Moon Tear": "#7440cc",
  "Soap": "#b09a62", "Soap Powder": "#c0b480", "Perfumed Soap": "#8078c0", "Perfumed Soap Powder": "#b070c8", "Moonlit Soap": "#a8bfd4",
  // magic and relics
  "Unstable Catalyst": "#8ab8d8", "Fertile Catalyst": "#94d8a4", "Resonant Catalyst": "#d8c878", "Eternal Catalyst": "#dc9ab4", "Philosopher's Stone": "#c8d8dc", "Oblivion Essence": "#a8302c", "Vitality Essence": "#b0a8b0", "Star Dust": "#ecd860", "Fairy Dust": "#3cc890",
  "Jupiter": "#5c9a44", "Saturn": "#e0a04c", "Mars": "#cc4434", "Venus": "#6474d4", "Mercury": "#3cb8b8", "Luna": "#8a48b8", "Sol": "#d0b03c",
  "Portal Sigil": "#68b8a8", "Grand Portal Sigil": "#8468d4", "Gelatinous Gridlock": "#2cb0a0"
};
