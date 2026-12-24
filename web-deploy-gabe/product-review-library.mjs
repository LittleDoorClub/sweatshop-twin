// December 21 source-checked review-model catalog. Sizes are model extents, not production specifications.
const products = [
  {
    "name": "Alien frame",
    "id": "S089",
    "status": "partial",
    "size": [
      108.001,
      139.954,
      10.0
    ],
    "printed": 2,
    "assembly": "Orca frame and cylindrical insert at build scale, relative position estimated. No matching alien figure identified.",
    "missing": [
      "Alien figure if supplied separately"
    ],
    "folder": "https://drive.google.com/drive/folders/1LwebGoEJf-L676HH0q19MqA6p50ynbC4"
  },
  {
    "name": "Anatomical Heart • framed",
    "id": "S002",
    "status": "modeled",
    "size": [
      143.699,
      243.403,
      43.044
    ],
    "printed": 3,
    "assembly": "Matched frame and backing from the frame register. Felt follows the panel outline. Relief centered against the felt at the 2 mm seat. Finish estimated from listing or wall reference.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1Kn_niM2C4s3yOiWYHpBn3_5dkdpPeX0x"
  },
  {
    "name": "Anatomical heart • magnet",
    "id": "S101",
    "status": "modeled",
    "size": [
      69.683,
      119.994,
      42.544
    ],
    "printed": 1,
    "assembly": "Source labeled anatomical heart magnet. Magnet dimensions and location inferred.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1EJ7K_acpfG14S8OrxD0Le_tFtn8A4Tmr"
  },
  {
    "name": "Baby Kraken and Giant Squid",
    "id": "S004",
    "status": "modeled",
    "size": [
      380.531,
      209.898,
      56.789
    ],
    "printed": 6,
    "assembly": "Pair from the two individual assemblies. Relative gap chosen for the front elevation.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1CAL2htxyCt7EGHh4wCkh3zne2_MR2g0v"
  },
  {
    "name": "Baby Kraken • octopus",
    "id": "S038",
    "status": "modeled",
    "size": [
      170.0,
      170.0,
      28.167
    ],
    "printed": 3,
    "assembly": "Matched frame and backing from the frame register. Felt follows the panel outline. Relief centered against the felt at the 2 mm seat. Finish estimated from listing or wall reference.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1ldPQBZHX4aPWO5KxP06GCLOy4pp8jUTb"
  },
  {
    "name": "Bare Nevermore",
    "id": "S076",
    "status": "modeled",
    "size": [
      46.109,
      106.878,
      52.362
    ],
    "printed": 1,
    "assembly": "Source print mesh kept at original scale. Hardware size and finish inferred.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1OS-qrBK4UaXYAd41zsuKAbqOZK2BsHNE"
  },
  {
    "name": "Baroque Giant Squid",
    "id": "S060",
    "status": "modeled",
    "size": [
      183.063,
      209.898,
      56.789
    ],
    "printed": 3,
    "assembly": "Matched frame and backing from the frame register. Felt follows the panel outline. Relief centered against the felt at the 2 mm seat. Finish estimated from listing or wall reference.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1-F88JsBp5c2uUKaGTkOtrjDc-RjVC2GE"
  },
  {
    "name": "Beauty of Spines",
    "id": "S058",
    "status": "partial",
    "size": [
      118.457,
      238.571,
      29.802
    ],
    "printed": 3,
    "assembly": "Inventory single spine variant. The matching placement in the ornate frame is estimated.",
    "missing": [
      "Check the single-spine size against the sold frame. Other sizes are separate variants."
    ],
    "folder": "https://drive.google.com/drive/folders/1UvpGyXIH1_qyVnfJDAVQWXukkhIpA_xc"
  },
  {
    "name": "Bird Arms • large",
    "id": "S007",
    "status": "missing",
    "size": null,
    "printed": null,
    "assembly": "",
    "missing": [
      "Large bird-arm mount and accessory print."
    ],
    "folder": ""
  },
  {
    "name": "Bloom That Bites Back",
    "id": "S010",
    "status": "partial",
    "size": [
      56.898,
      68.091,
      61.041
    ],
    "printed": 1,
    "assembly": "Loose open pod from the files attached to the framed listing. The same STL is also used by the potted sculpture. No frame or flat back has been inferred.",
    "missing": [
      "Exact framed flower, surround and panel. The catalog also links the potted plant files."
    ],
    "folder": "https://drive.google.com/drive/folders/1bF20PLro54v78smH_ROE5rSnYhNQ0_MR"
  },
  {
    "name": "Bones of the Warren",
    "id": "S046",
    "status": "modeled",
    "size": [
      49.56,
      124.286,
      31.228
    ],
    "printed": 1,
    "assembly": "Ivory listing finish. An exact-source job on Hawk used black PLA, as recorded separately.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1s2PLPlKKHPhLUbMIbLBU_9R56FOL89MW"
  },
  {
    "name": "Crimson Reliquary",
    "id": "S059",
    "status": "partial",
    "size": [
      85.514,
      177.771,
      8.996
    ],
    "printed": 2,
    "assembly": "One original 7-inch frame extracted from a two-up plate with same-family panel. No verified vertebra mesh for this size.",
    "missing": [
      "Three accurately scaled spine inserts for the 7-inch surround. The loose 180 mm trio is too large."
    ],
    "folder": "https://drive.google.com/drive/folders/12RSD5KUkoiWeV3Whndui4Um6_vFkmV2g"
  },
  {
    "name": "Crow Lovers",
    "id": "S077",
    "status": "missing",
    "size": null,
    "printed": null,
    "assembly": "",
    "missing": [
      "Two crow portraits, hat, floral headpiece, rectangular frame and panel."
    ],
    "folder": ""
  },
  {
    "name": "Crowned Calavera Rose",
    "id": "S052",
    "status": "missing",
    "size": null,
    "printed": null,
    "assembly": "",
    "missing": [
      "Skull, rose, horn and comb print files for this exact design."
    ],
    "folder": ""
  },
  {
    "name": "Death Blossom • hair fork",
    "id": "S020",
    "status": "partial",
    "size": [
      55.932,
      139.352,
      21.667
    ],
    "printed": 1,
    "assembly": "FINA.stl is the assembled flower and fork. The catalog also mentions a skull, which is not evident on this mesh.",
    "missing": [
      "Confirm skull detail on the rose fork."
    ],
    "folder": "https://drive.google.com/drive/folders/1QXMDQkNWPa9fQ9IQuWQOxNYQFQcimCi5"
  },
  {
    "name": "Death Moth",
    "id": "S084",
    "status": "modeled",
    "size": [
      42.592,
      49.39,
      3.286
    ],
    "printed": 1,
    "assembly": "Print dimensions preserved. Render finish is a visual estimate unless backed by a specific print record.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1--3pdjeF4F4nei4eR7TSj6C4TI7kQ2Wy"
  },
  {
    "name": "DeathBloom",
    "id": "S085",
    "status": "modeled",
    "size": [
      31.601,
      35.0,
      3.997
    ],
    "printed": 1,
    "assembly": "Print dimensions preserved. Render finish is a visual estimate unless backed by a specific print record.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1M8clg6kWQP2W_Et-se5NNxKtJ34nR0N2"
  },
  {
    "name": "Demogorgon • baroque frame",
    "id": "S014",
    "status": "partial",
    "size": [
      167.332,
      180.62,
      12.562
    ],
    "printed": 1,
    "assembly": "The only linked STL is titled Demo gorgone busto(2).stl. The triangles form an ornate rectangular frame. It is kept as a candidate only.",
    "missing": [
      "Five-petal mouth relief, backing and confirmed matching surround. The candidate bust file contains a frame."
    ],
    "folder": "https://drive.google.com/drive/folders/1BXN1Zb8VTx-_BJtm75qjzflICxR9QnwN"
  },
  {
    "name": "Dick Prank",
    "id": "S091",
    "status": "modeled",
    "size": [
      61.408,
      119.61,
      75.968
    ],
    "printed": 1,
    "assembly": "Original print geometry at source scale. Finish and assembled orientation inferred from the listing.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1sd59aDZJwCRB9E-TPP-5cqWsJq12Lok4"
  },
  {
    "name": "Dog Teeth After All",
    "id": "S066",
    "status": "partial",
    "size": [
      195.256,
      202.193,
      47.648
    ],
    "printed": 3,
    "assembly": "Wolf crest frame with integrated decoration. Open jaw print is a single body. Crest and upper skull variants are separate revisions.",
    "missing": [
      "Verify the separate wolf crest and jaw variant against this framed skull."
    ],
    "folder": "https://drive.google.com/drive/folders/1ZHuMJPVlFXWDLAg1wGW7s74yxxJaMhdA"
  },
  {
    "name": "Dressed for the Drive",
    "id": "S054",
    "status": "modeled",
    "size": [
      59.226,
      64.104,
      24.691
    ],
    "printed": 8,
    "assembly": "Four 23.6 mm small-recess caps. One instance of the 19.151 mm bow per skull. Pairing and pin positions need a fit check. Color is the light listing variant.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/16BBt7iMD3zjgD2T-k1gGDH1P6RitO84h"
  },
  {
    "name": "Fat Raven • Edgar Allan Dough",
    "id": "S047",
    "status": "modeled",
    "size": [
      170.171,
      166.591,
      167.572
    ],
    "printed": 2,
    "assembly": "150 mm full raven and separate creased hat. Hat placement estimated.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1aFm2CW1n-i8mMqQu878n9HiJFvYxv0ZS"
  },
  {
    "name": "Forest mask",
    "id": "S087",
    "status": "modeled",
    "size": [
      89.54,
      94.049,
      24.908
    ],
    "printed": 1,
    "assembly": "Leaf-edged relief source. Finish estimated. The separate layered artwork is an alternative.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1svxB3YSMrPlNVc9OUAHPWG3XVhkqOJo_"
  },
  {
    "name": "Gold spine desk lamp",
    "id": "S022",
    "status": "modeled",
    "size": [
      202.982,
      585.933,
      221.883
    ],
    "printed": 6,
    "assembly": "Gold edition of the full desktop lamp with a dark shade. See separate Low Glow model for the miniature.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1vzwVBY9YFWkVDoLFdmBnKrLz5wDLK17Q"
  },
  {
    "name": "Goth Baddie",
    "id": "S088",
    "status": "modeled",
    "size": [
      106.491,
      174.155,
      74.741
    ],
    "printed": 1,
    "assembly": "Original print geometry at source scale. Finish and assembled orientation inferred from the listing.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1oKbZy3KQlKT4mPBisj0NOwNQFtBHcRgu"
  },
  {
    "name": "Gothic rose • magnet",
    "id": "S081",
    "status": "partial",
    "size": [
      44.472,
      44.473,
      27.163
    ],
    "printed": 1,
    "assembly": "Loose rose component presented as a candidate only. Not confirmed against the magnet listing.",
    "missing": [
      "Confirm whether the same rose is used for the historical magnet. No dedicated magnet mesh found."
    ],
    "folder": "https://drive.google.com/drive/folders/17mtDOgH8bsYci0zAUoQ6aK-nY1dyO31t"
  },
  {
    "name": "Graboid • bookend",
    "id": "S073",
    "status": "partial",
    "size": [
      146.15,
      122.401,
      196.573
    ],
    "printed": 2,
    "assembly": "Upright from the named bookend 3MF. One full-size PETG head from the associated X1C project, centered on the upright. Confirm head revision, tongue and socket position. Slicer cutters are excluded from the display mesh.",
    "missing": [
      "Verify separate mouth insert and head revision."
    ],
    "folder": "https://drive.google.com/drive/folders/1YbiBYzwkOdovgjwSDKrg55N-wzyLuwdY"
  },
  {
    "name": "Grief, Framed",
    "id": "S026",
    "status": "missing",
    "size": null,
    "printed": null,
    "assembly": "",
    "missing": [
      "Cubone skull, club and display frame."
    ],
    "folder": ""
  },
  {
    "name": "Heart in Bloom",
    "id": "S027",
    "status": "modeled",
    "size": [
      74.413,
      162.13,
      67.117
    ],
    "printed": 2,
    "assembly": "One continuous hand and flower print with a painted petal region. The separate heart is centered on the bloom. Color boundary and insertion depth estimated.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/11j3N8QleGS3b7q0xCTOtciF2rANPea9h"
  },
  {
    "name": "High Vibe, Low Pressure",
    "id": "S078",
    "status": "modeled",
    "size": [
      232.678,
      52.068,
      45.728
    ],
    "printed": 4,
    "assembly": "Four instances of the final crystal valve-cap file at source scale. Full meshes share a buffer with separate named nodes. Arrangement for display.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1w9Y0E15c3Zj9lujR3WnQ6P5vaeLELuD9"
  },
  {
    "name": "House tickets • Jungle House",
    "id": "S092",
    "status": "modeled",
    "size": [
      56.0,
      28.147,
      2.02
    ],
    "printed": 1,
    "assembly": "Print dimensions preserved. Render finish is a visual estimate unless backed by a specific print record.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/18O9ejSBphBcfL18DbspNxHnLCLn_oz3-"
  },
  {
    "name": "House tickets • Medusa",
    "id": "S094",
    "status": "modeled",
    "size": [
      55.0,
      27.645,
      1.984
    ],
    "printed": 1,
    "assembly": "Scaled using the saved project build matrix. Confirm the property label before placement.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/13C-DtJMYRsBwLMD2NQCMT2IbFbU4GQrC"
  },
  {
    "name": "House tickets • Tiny House",
    "id": "S093",
    "status": "modeled",
    "size": [
      55.707,
      28.0,
      2.009
    ],
    "printed": 1,
    "assembly": "TH tickets.3mf contains the text Tiny House, verified by rendering the raised lettering. No Tree House label appears in this part.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1OmacQ13sJ2QUFHhIVYDdkhEbdSrutKx5"
  },
  {
    "name": "House tickets • Tree House",
    "id": "S095",
    "status": "missing",
    "size": null,
    "printed": null,
    "assembly": "",
    "missing": [
      "Tree House lettering. TH tickets.3mf renders Tiny House."
    ],
    "folder": ""
  },
  {
    "name": "Jester Mood • Jester Girl",
    "id": "S030",
    "status": "modeled",
    "size": [
      150.0,
      216.0,
      66.467
    ],
    "printed": 3,
    "assembly": "Jester R3 matched review frame and backing. Body is the indexed main print. Placement and face finish are estimates.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/18NU7hlcn347ZF8JP0YhNHq4AeRnOKNMY"
  },
  {
    "name": "Jumanji gift",
    "id": "S096",
    "status": "modeled",
    "size": [
      172.61,
      60.0,
      42.573
    ],
    "printed": 4,
    "assembly": "Four separate prints isolated at the gaps between the figures in the original plate STL. Every source triangle retained.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/13bN5vSa-Ns5_e0cPrRcD_gBETwzGufVD"
  },
  {
    "name": "Labubu death whistle",
    "id": "S080",
    "status": "modeled",
    "size": [
      62.194,
      76.339,
      61.714
    ],
    "printed": 1,
    "assembly": "Original geometry, front pose and finish inferred. No physical fit check.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/14OJiuJyZdTTovdPSsLgF_6gDxevLqJ20"
  },
  {
    "name": "Light Crystal Energy",
    "id": "S074",
    "status": "modeled",
    "size": [
      105.688,
      97.684,
      85.479
    ],
    "printed": 1,
    "assembly": "Printed source from the magnet shelf. Magnet size and seating are approximate. The two crystal listings share a file pool. Variant pairing inferred from finish.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1pgji7IYgN4N5CtxBjZHk8CB6oHlDrBdn"
  },
  {
    "name": "Little Shop, Big Teeth",
    "id": "S011",
    "status": "modeled",
    "size": [
      72.0,
      167.046,
      74.52
    ],
    "printed": 3,
    "assembly": "Plate, stem and one interchangeable pod option per assembly. Nonprinted pot is an estimate. Verify the tongue and pot for this variant.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1dSFWoz6G47vlhrH0v8ZbLJFj2RqsgpAa"
  },
  {
    "name": "Low Glow • mini spine lamp",
    "id": "S008",
    "status": "modeled",
    "size": [
      70.068,
      179.078,
      75.863
    ],
    "printed": 3,
    "assembly": "Mini assembly using original socket and pin centers with a 7 mm overlap at the shoulder. Lamp hardware and visible finishes estimated.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1El_O1UPU73V8jkpB39h1VwG3IeR1f2aF"
  },
  {
    "name": "Mantis art",
    "id": "S100",
    "status": "modeled",
    "size": [
      189.288,
      204.556,
      13.0
    ],
    "printed": 2,
    "assembly": "Original frame and embossed panel taken from the same two-plate Orca project at saved print scales. Alignment estimated.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1511Ga2Y-9_OF5T1hFJNBHGGdRDbh8-vB"
  },
  {
    "name": "Meditating Om Gnome",
    "id": "S068",
    "status": "modeled",
    "size": [
      58.65,
      47.459,
      34.082
    ],
    "printed": 1,
    "assembly": "Source print mesh kept at original scale. Hardware size and finish inferred.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1KCK1I0JBYo8nHDvXmAhnW-Lehx3U1KAx"
  },
  {
    "name": "Medusa Duck • framed",
    "id": "S079",
    "status": "modeled",
    "size": [
      182.161,
      266.217,
      61.374
    ],
    "printed": 3,
    "assembly": "The 20 mm outer frame comes from the editable Medusa duck frame 3MF. The 1.2 mm STL is only a silhouette. Centered the half duck on its oval backing. Lining choice and exact seating are estimates.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/11eCWv3kiTEmoMqPFDpaNYw5-Sg45zZrN"
  },
  {
    "name": "Medusa Duck • statue",
    "id": "S082",
    "status": "missing",
    "size": null,
    "printed": null,
    "assembly": "",
    "missing": [
      "Full Medusa Duck statue. Only the cut relief is identified."
    ],
    "folder": ""
  },
  {
    "name": "Moo Deng the Venerable",
    "id": "S036",
    "status": "modeled",
    "size": [
      146.955,
      148.333,
      263.428
    ],
    "printed": 3,
    "assembly": "Whole hippo 3MF at its uniform 1.00421537 plate scale and the separate moodan eye STL from the product register. Both eye seats and finish estimated. Length matches the nominal 262 mm variant.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1wWRwQ1PU7m8_J1T1GrPp_2c-6N3tmf6q"
  },
  {
    "name": "Moo Deng • bookend",
    "id": "S035",
    "status": "modeled",
    "size": [
      120.0,
      140.425,
      94.47
    ],
    "printed": 4,
    "assembly": "Dedicated base and head. Two eye inserts from the matching single-eye project, without batch copies. Seat and eye positions approximate.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1FnbGhZjKriWMdNtamFc2_z1sUuDDTq6s"
  },
  {
    "name": "Moo Deng • earrings",
    "id": "S099",
    "status": "modeled",
    "size": [
      73.498,
      52.65,
      41.939
    ],
    "printed": 6,
    "assembly": "Both bodies are the earring 3MF objects, not the oversized master. Eye master reduced to the same 21.525% ratio. Eye placement and brass rings inferred.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/15L9EOnx4YQtaYRGdZv8J1pRQ5kvUep1e"
  },
  {
    "name": "Moo Deng • magnet",
    "id": "S098",
    "status": "modeled",
    "size": [
      88.357,
      95.053,
      76.641
    ],
    "printed": 3,
    "assembly": "Dedicated magnet STL at 80% of the bookend head, with the 0.8 project setting applied to both eye instances. Magnet and eye positions estimated.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1pgkPYm6o7gukhKi4SyXlkUmeoVTjHj0L"
  },
  {
    "name": "Moth Man of Mayhem",
    "id": "S037",
    "status": "modeled",
    "size": [
      176.251,
      178.108,
      58.274
    ],
    "printed": 5,
    "assembly": "The single domed-eye STL is instantiated twice. Eye positions and finishes require confirmation.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/12-CjlRhnnPpYvxXgDZYC67gA3nsPjmUh"
  },
  {
    "name": "Murmuration of Shadows",
    "id": "S017",
    "status": "partial",
    "size": [
      211.109,
      220.878,
      52.362
    ],
    "printed": 8,
    "assembly": "The listing calls for eight skulls. Shared loose raven skull used at unscaled size for each. Arrangement provisional, without a fabricated frame.",
    "missing": [
      "Exact rectangular surround, backing and scaled skull layout"
    ],
    "folder": "https://drive.google.com/drive/folders/10dhR-kr7NUE2ETQMVv1GzdY4VdOJhCZ3"
  },
  {
    "name": "Our Lady of the Corner Store",
    "id": "S039",
    "status": "modeled",
    "size": [
      58.884,
      150.109,
      46.761
    ],
    "printed": 1,
    "assembly": "Fused bottle and figure in the source print. Dark finish from catalog.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1cVI6Lz8pvuda8MLY6ZqAvi9CfR9d-BLl"
  },
  {
    "name": "Phantom with potion bottle",
    "id": "S041",
    "status": "modeled",
    "size": [
      128.587,
      200.0,
      121.344
    ],
    "printed": 1,
    "assembly": "The grim.3mf sphere is a bottle reference, represented by a separate glass vessel. This is the strongest match for the bottle listing. The separate ring dish remains unverified.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1GJvyTOEtWpc786THoxstnwwElvSTDckY"
  },
  {
    "name": "PowerDetect passive tool adapter",
    "id": "S040",
    "status": "missing",
    "size": null,
    "printed": null,
    "assembly": "",
    "missing": [
      "Final passive adapter. The available ring ladder is a test gauge."
    ],
    "folder": ""
  },
  {
    "name": "Quoth, in Bone • framed raven skull",
    "id": "S018",
    "status": "modeled",
    "size": [
      126.619,
      133.172,
      54.362
    ],
    "printed": 3,
    "assembly": "Oval panel rotated to portrait. Fit to the older frame is inferred.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1ANyy84H6L_4xCph7SHO1p4onR8ScpJMc"
  },
  {
    "name": "Raven • magnet",
    "id": "S102",
    "status": "modeled",
    "size": [
      45.648,
      102.299,
      55.938
    ],
    "printed": 1,
    "assembly": "Printed source from the magnet shelf. Magnet size and seating are approximate.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1--yodsPsYMY1bbBw6_jHkuMZ_vaTk0Mz"
  },
  {
    "name": "Rhinoceros beetle • magnet",
    "id": "S075",
    "status": "modeled",
    "size": [
      48.14,
      100.247,
      38.364
    ],
    "printed": 1,
    "assembly": "Printed source from the magnet shelf. Magnet size and seating are approximate.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1V9HY0SWdsjU05ngVxhEBnKvtQ5aW4YF7"
  },
  {
    "name": "She Sang Them Ashore • siren",
    "id": "S051",
    "status": "modeled",
    "size": [
      189.406,
      189.54,
      25.118
    ],
    "printed": 3,
    "assembly": "Matched frame and backing from the frame register. Felt follows the panel outline. Relief centered against the felt at the 2 mm seat. Finish estimated from listing or wall reference.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1-VUXOl1ukD4n4RROc8E_mf_fjrbeqjpq"
  },
  {
    "name": "Skull earring",
    "id": "S086",
    "status": "modeled",
    "size": [
      30.676,
      31.708,
      28.143
    ],
    "printed": 2,
    "assembly": "Original earring shelf skull and its own 21.805 mm bow. One earring. Jump ring size and clip position inferred.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/12tQ52yW1vat9nf-s45jmPRLJwKv5vYOU"
  },
  {
    "name": "Steel rose",
    "id": "S097",
    "status": "modeled",
    "size": [
      56.0,
      28.178,
      2.071
    ],
    "printed": 1,
    "assembly": "Print dimensions preserved. Render finish is a visual estimate unless backed by a specific print record.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1Isfcp59wzvlF_zM2aLDoZSYaZFeoC0yA"
  },
  {
    "name": "The Bare Backbone",
    "id": "S021",
    "status": "partial",
    "size": [
      256.916,
      1585.152,
      207.227
    ],
    "printed": 7,
    "assembly": "Ribless revision. Base and lower pole shared by inference. The socket is a nonprinted stand-in. The indexed Big lamp bulb holder 1.gcode.3mf has no triangle mesh.",
    "missing": [
      "Exact printed bulb holder mesh and lower-pole variant confirmation"
    ],
    "folder": "https://drive.google.com/drive/folders/1qQ4tjHjs1TiBiK8hsl-H5DEW-iLXH8uM"
  },
  {
    "name": "The Count’s Remains",
    "id": "S065",
    "status": "partial",
    "size": [
      167.332,
      180.62,
      35.276
    ],
    "printed": 3,
    "assembly": "Single open-jaw skull on shared rectangular frame variant. Separate jaws and bat crest belong to other versions.",
    "missing": [
      "Verify the separate bat crest and jaw variant against this framed skull."
    ],
    "folder": "https://drive.google.com/drive/folders/18MsasOv_NtO6cD_SDoD0qXQkBdKzeKoL"
  },
  {
    "name": "The Dead Outlaw • cowboy skull",
    "id": "S053",
    "status": "modeled",
    "size": [
      135.303,
      122.602,
      135.303
    ],
    "printed": 3,
    "assembly": "Dead Outlaw. The cowboy project contains all three parts including the base filed under Dead Outlaw. Pedestal and brim insert depths are estimates.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1FKM9lSVYslO8SJKGugVnpV2-C5IN411H"
  },
  {
    "name": "The Door to Somewhere Small",
    "id": "S015",
    "status": "modeled",
    "size": [
      65.736,
      100.535,
      5.34
    ],
    "printed": 1,
    "assembly": "DUNGEON FINAL 2 matched to the stone arch, barred window, straps and outline in the shop photo. Confirm final size variant. One physical part with a simplified finish.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1bKPg5StM3yBa9hhfoVC22bBWZt3JJGWV"
  },
  {
    "name": "The Executioner and Great Knife • magnets",
    "id": "S042",
    "status": "modeled",
    "size": [
      108.541,
      175.0,
      46.241
    ],
    "printed": 2,
    "assembly": "3MF negative magnet volumes locate two nominal 17.8 x 4.8 mm inserts. Blade magnet size estimated. Independent pieces presented side by side. The unmodified shells retain any regions removed only by the slicer.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1-ScGPR0nNYXmTeyuCGyDFHglOIlAi8I8"
  },
  {
    "name": "The Executioner and Great Knife • wall set",
    "id": "S044",
    "status": "modeled",
    "size": [
      433.268,
      230.42,
      47.629
    ],
    "printed": 6,
    "assembly": "Side by side as in the catalog. Wall sword from the dedicated STL, separate from the single magnet. Current source spans 209.42 mm. Inventory recorded 194.13 mm. Pair spacing and finish estimated.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1kjTQOjNIiX3rscQlH8Yy0piPWUnf7n9G"
  },
  {
    "name": "The Executioner • magnet",
    "id": "S043",
    "status": "modeled",
    "size": [
      60.683,
      150.0,
      46.241
    ],
    "printed": 1,
    "assembly": "3MF negative volumes used for magnet size and centers. Modeled component shell retained before slicing.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1pkLt2Ir7Q5tWRXSThgSBxF3zBlx71e5U"
  },
  {
    "name": "The Executioner • Pyramid Head",
    "id": "S045",
    "status": "modeled",
    "size": [
      166.494,
      230.42,
      47.629
    ],
    "printed": 3,
    "assembly": "Matched raised keyhole and Made by Maya review pair, plus production relief. No print clearance implied.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/193V5fXz-5HsOIUtyInr4pLf4hPcP2MH0"
  },
  {
    "name": "The Fairy That Thought Too Hard",
    "id": "S016",
    "status": "modeled",
    "size": [
      171.621,
      248.129,
      17.032
    ],
    "printed": 3,
    "assembly": "Orca master has three original meshes. Window location comes from the component transform. Seated figure placed from the listing. Size follows the saved plate.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/18ITiLHhoy2mGQqsym8xl8XH3eX8j54d7"
  },
  {
    "name": "The Fridge Altar",
    "id": "S061",
    "status": "partial",
    "size": [
      96.717,
      117.85,
      85.479
    ],
    "printed": 1,
    "assembly": "Printed source from the magnet shelf. Magnet size and seating are approximate. The two crystal listings share a file pool. Variant pairing inferred from finish.",
    "missing": [
      "Identify the salvaged details used on this particular altar."
    ],
    "folder": "https://drive.google.com/drive/folders/1VgHQNVwAO5xSDqAA8rwv9MrEcFq7yY60"
  },
  {
    "name": "The Fridge Graboid",
    "id": "S062",
    "status": "modeled",
    "size": [
      67.407,
      63.923,
      96.254
    ],
    "printed": 1,
    "assembly": "Single Graboid print with an approximate purchased magnet at the mounting plane. Inventory cites A1 0.6 PETG. Magnet stock dimensions are unconfirmed.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/122RXmepK9AJmZZgvdm6IdC1teXM7xsla"
  },
  {
    "name": "The Ghost Who Never Finishes",
    "id": "S050",
    "status": "modeled",
    "size": [
      128.587,
      191.425,
      129.837
    ],
    "printed": 1,
    "assembly": "Original RUBIKS CUBE GRIM.3mf component at 0.8 scale, one of two plate copies. Tilted nominal 57 mm cube follows the placement guide. Verify grip and cube size.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1kLPP0UBjM2zuiEKx46sHF79CN9KDavzH"
  },
  {
    "name": "The Gilded Gasp",
    "id": "S028",
    "status": "modeled",
    "size": [
      176.251,
      178.108,
      94.147
    ],
    "printed": 3,
    "assembly": "Matched frame and backing from the frame register. Felt follows the panel outline. Relief centered against the felt at the 2 mm seat. Finish estimated from listing or wall reference.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1B0OKdFZkguuBYaLxqUI8CyQiJlDbtzDA"
  },
  {
    "name": "The Great Knife • framed",
    "id": "S025",
    "status": "modeled",
    "size": [
      247.043,
      105.215,
      13.33
    ],
    "printed": 3,
    "assembly": "Revision D 10 mm frame and centered backing. Wall sword from the STL at the S025 Drive link, separate from the magnet. Current file spans 209.42 mm, compared with 194.13 mm in the historical inventory. File dimensions retained. Confirm sold revision.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1_LQnTMwH8AJIp6JMPjUfggnJpLULQxTH"
  },
  {
    "name": "The Great Knife • magnet",
    "id": "S070",
    "status": "modeled",
    "size": [
      175.0,
      30.4,
      5.905
    ],
    "printed": 1,
    "assembly": "Source print mesh kept at original scale. Hardware size and finish inferred.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1VbHjKemhqyYulCXBRNEmVnjhWnPR6OUx"
  },
  {
    "name": "The Heart That Remains",
    "id": "S071",
    "status": "modeled",
    "size": [
      182.857,
      256.0,
      77.911
    ],
    "printed": 4,
    "assembly": "Deep cage with printed peg. Insert placed using the measured centers of the peg and its socket. Frame fit estimated.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1olcCJ4Hcs8Dy4vyGP5IOEfHs7uWZPH61"
  },
  {
    "name": "The Heart That Stays",
    "id": "S003",
    "status": "modeled",
    "size": [
      90.038,
      119.058,
      115.302
    ],
    "printed": 2,
    "assembly": "Separate front and rear shells follow the heart.3mf component transforms. Four pairs of nominal 8 x 2 mm magnets at the negative-volume centers. Magnets represented separately. No Boolean cuts applied to the source shells. Bottle dimensions unconfirmed.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1xDyPdcgwfl58WlvWFUOD4jP5e-xwwTJY"
  },
  {
    "name": "The House Spine • rib cage floor lamp",
    "id": "S049",
    "status": "modeled",
    "size": [
      313.98,
      1521.126,
      232.531
    ],
    "printed": 9,
    "assembly": "Rib cage floor lamp with two mirrored halves, an illuminated heart and the mini shade option. Shared middle pole and shade selection follow the prior lamp assembly study. Confirm the sold shade and color option.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1d4foxsUjWwoq4D4f5Bi4R-KrYjxZjxYq"
  },
  {
    "name": "The Librarian’s Backbone",
    "id": "S057",
    "status": "modeled",
    "size": [
      202.982,
      585.933,
      221.883
    ],
    "printed": 6,
    "assembly": "Pair of mirrored 347.67 mm spine halves. Pin, sleeve and shade positions are estimated from socket centers. The separate 354 mm left-half file is a different size.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/18O_iXBZjXEG2-pruLr67u3P51pGJHZ3H"
  },
  {
    "name": "The Little Legionary • beetle",
    "id": "S005",
    "status": "modeled",
    "size": [
      208.18,
      260.494,
      38.661
    ],
    "printed": 3,
    "assembly": "Matched frame and backing from the frame register. Felt follows the panel outline. Relief centered against the felt at the 2 mm seat. Finish estimated from listing or wall reference.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1JrCM0DezDt5VDa-ThOXyXS2cQIP89Gny"
  },
  {
    "name": "The Patient One • Blob magnet",
    "id": "S009",
    "status": "partial",
    "size": [
      95.0,
      125.805,
      56.248
    ],
    "printed": 1,
    "assembly": "Flat-back Zhdun source at native size. The indexed production file is G-code only. Magnet scale and cavity positions are unverified.",
    "missing": [
      "Confirmed magnet plate scale and cavity geometry"
    ],
    "folder": "https://drive.google.com/drive/folders/1ItmFsA8HxuxAyBkRJgs6PLsytl793rbH"
  },
  {
    "name": "The Phantom’s Pocket",
    "id": "S019",
    "status": "partial",
    "size": [
      96.223,
      150.0,
      91.076
    ],
    "printed": 1,
    "assembly": "Small reaper from the linked trinket-holder file set. The bottle version is listed separately. No tray was added without identifying its shape.",
    "missing": [
      "Separate ring dish or tray revision. The potion holder uses a bottle."
    ],
    "folder": "https://drive.google.com/drive/folders/1FXjzZQmyxRIFVJqU1AFDHcsu-HxYFUHI"
  },
  {
    "name": "The Rose That Blackened",
    "id": "S072",
    "status": "modeled",
    "size": [
      156.329,
      184.0,
      27.163
    ],
    "printed": 3,
    "assembly": "Victorian frame and rose matched by the sales register. Backing chosen from Rose Frame stock, size and position need confirmation.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/11976DuWMf1c-eFd8QKIoTm63JSmMdIH1"
  },
  {
    "name": "The Secret Five",
    "id": "S063",
    "status": "modeled",
    "size": [
      119.984,
      34.996,
      25.979
    ],
    "printed": 5,
    "assembly": "Five individual instances of the indexed valve cap at native size, arranged for display.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1kDnX05BUCsdlR7y7vrOujGUEYP3d7GBB"
  },
  {
    "name": "The Serpent Crown",
    "id": "S031",
    "status": "modeled",
    "size": [
      119.237,
      249.588,
      72.865
    ],
    "printed": 1,
    "assembly": "Original print geometry at source scale. Finish and assembled orientation inferred from the listing.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1RjwFYltM9F0Ntg9BeeD8czE8_RjTv4yb"
  },
  {
    "name": "The Serpent’s Confession",
    "id": "S055",
    "status": "partial",
    "size": [
      130.0,
      186.878,
      14.73
    ],
    "printed": 2,
    "assembly": "Native snake frame and whole snake meshes. Pairing supported by the miniature Orca project. No matched panel found.",
    "missing": [
      "Matching backing"
    ],
    "folder": "https://drive.google.com/drive/folders/12Mekgn_6ealwi9-k9Bw6vpqty3owyRiU"
  },
  {
    "name": "The Stone Cold Stare",
    "id": "S032",
    "status": "modeled",
    "size": [
      160.309,
      230.448,
      56.402
    ],
    "printed": 3,
    "assembly": "Matched frame and backing from the frame register. Felt follows the panel outline. Relief centered against the felt at the 2 mm seat. Finish estimated from listing or wall reference.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1jBMyjndK04hQrFik8Um7i7OUJiih9dUK"
  },
  {
    "name": "The Tremor Keepsake",
    "id": "S024",
    "status": "partial",
    "size": [
      161.5,
      161.5,
      138.328
    ],
    "printed": 2,
    "assembly": "10.33 mm frame study with thick-fang body. Backing withheld because the indexed options conflict with the hanger. No substitute backing used.",
    "missing": [
      "Matching uncut Made by Maya backing and felt position",
      "Released matching backing and final slug placement. The loose slug is linked separately."
    ],
    "folder": "https://drive.google.com/drive/folders/1Doe23kT3pROQQJWIF-ng07Scvl9zeo3u"
  },
  {
    "name": "The Waiting One • Zhdun figure",
    "id": "S029",
    "status": "modeled",
    "size": [
      125.699,
      150.0,
      134.523
    ],
    "printed": 1,
    "assembly": "Original print geometry at source scale. Finish and assembled orientation inferred from the listing.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1H9HTvMb7axCWwAp8SZloTET9K16nbfvE"
  },
  {
    "name": "The Waiting One • Zhdun wall art",
    "id": "S069",
    "status": "modeled",
    "size": [
      143.699,
      243.403,
      56.248
    ],
    "printed": 3,
    "assembly": "Matched frame and backing from the frame register. Felt follows the panel outline. Relief centered against the felt at the 2 mm seat. Finish estimated from listing or wall reference.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1iUcH6npwtn8dEPbSKcIHf_kUXv3hjBmJ"
  },
  {
    "name": "Vampire and Werewolf • framed pair",
    "id": "S064",
    "status": "partial",
    "size": [
      389.294,
      202.193,
      47.648
    ],
    "printed": 6,
    "assembly": "Two independent matching wall displays. The gap is a presentation choice. All component sizes and source identities carried over from the individual models.",
    "missing": [
      "Verify the crest and jaw variants for both individual framed skulls."
    ],
    "folder": "https://drive.google.com/drive/folders/1es2rEx-zqrRPxPYvSI2BVdFNfuIacum_"
  },
  {
    "name": "Vampire • magnet",
    "id": "S103",
    "status": "modeled",
    "size": [
      106.828,
      102.718,
      39.428
    ],
    "printed": 1,
    "assembly": "Printed source from the magnet shelf. Magnet size and seating are approximate.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1IEe-j9mNaK7UtkrjUY0OE3ZkY41EkwpD"
  },
  {
    "name": "Velvet Fang",
    "id": "S083",
    "status": "missing",
    "size": null,
    "printed": null,
    "assembly": "",
    "missing": [
      "Velvet Fang subject, matching frame and panel."
    ],
    "folder": ""
  },
  {
    "name": "Vulvasaurus",
    "id": "S090",
    "status": "modeled",
    "size": [
      89.898,
      96.997,
      57.476
    ],
    "printed": 1,
    "assembly": "Original print geometry at source scale. Finish and assembled orientation inferred from the listing.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1qb7nwmjZ5_jM3LpMDT80dBbLNngP4unB"
  },
  {
    "name": "Werewolf • magnet",
    "id": "S104",
    "status": "modeled",
    "size": [
      114.796,
      89.562,
      66.593
    ],
    "printed": 1,
    "assembly": "Printed source from the magnet shelf. Magnet size and seating are approximate.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1DxlaA6Z-FDp4cHDQJvIqqFKRBlRRBx19"
  },
  {
    "name": "Whiskers, After • cat skull",
    "id": "S012",
    "status": "modeled",
    "size": [
      155.224,
      162.143,
      60.931
    ],
    "printed": 3,
    "assembly": "Matched frame and backing from the frame register. Felt follows the panel outline. Relief centered against the felt at the 2 mm seat. Finish estimated from listing or wall reference.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1eKBb9aBFpAtYRgpb87vqZkVKJLne-i9f"
  },
  {
    "name": "Witchy Cat and Purrdiction Ball",
    "id": "S067",
    "status": "modeled",
    "size": [
      153.488,
      334.971,
      142.608
    ],
    "printed": 2,
    "assembly": "8 ball cat PRINT and separate witch hat. The fortune ball is a purchased placeholder. Diameter, head fit and finish are inferred.",
    "missing": [],
    "folder": "https://drive.google.com/drive/folders/1cNU7c4Oe4GvrJv_av9SdfDzzukU71PVS"
  }
];
const normalize = text => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function findReviewModel(query) {
  const text = ' ' + normalize(String(query)) + ' ';
  const matched = products.filter(product => text.includes(' ' + normalize(product.name) + ' ')
    || text.includes(' ' + normalize(product.id) + ' '));
  return matched.sort((a, b) => b.name.length - a.name.length).slice(0, 2).map(product =>
    [product.name + ' (' + product.id + '), review model: ' + product.status,
     product.size ? 'Model extent, mm: ' + product.size.join(' × ') : '',
     Number.isInteger(product.printed) ? 'Printed nodes in this model: ' + product.printed : '',
     product.assembly,
     product.missing.length ? 'Open items: ' + product.missing.join('; ') : '',
     product.folder ? 'Review assets: ' + product.folder : '',
     'Use the production source or Gabe’s confirmation before treating this model as a build specification.'].filter(Boolean).join('\n')
  ).join('\n\n');
}
