export const wallProducts = {
  "projection": {
    "description": "Mount poses fitted against the full-resolution registered Aholo view using the same camera in Capture and Twin. Cross-checked against IMG_2667, X5 panorama 061 and the original orthographic point sample. Uniform assembly scaling preserves print aspect ratio.",
    "wallSurfaceX": 2.481,
    "pointCloudWallX": 2.48,
    "revision": "December 13 archive, authenticated December 15–16 PRINT STLs, and December 17 current files and image-driven candidate matches. Mounted revisions are unverified.",
    "measuredWallXRange": [
      2.475,
      2.495
    ]
  },
  "slots": [
    {
      "slot": 0,
      "name": "Small dark arched display",
      "z": -1.1874,
      "y": 2.064,
      "w": 0.14,
      "h": 0.21
    },
    {
      "slot": 1,
      "name": "Gold oval with pale cutout",
      "z": -1.3803,
      "y": 2.1275,
      "w": 0.19,
      "h": 0.25
    },
    {
      "slot": 2,
      "name": "Siren medallion",
      "z": -1.5883,
      "y": 2.1729,
      "w": 0.18,
      "h": 0.2,
      "match": "probable",
      "parts": [
        [
          "M072",
          "gold"
        ],
        [
          "M073",
          "pewter",
          0.01
        ]
      ],
      "mesh": "wall-02.glb",
      "source": {
        "M072": {},
        "M073": {}
      },
      "meshBytes": 739708,
      "meshSha256": "d551cf486a09a1bbcf56ae558ca3117f11a7b68aede99a504f534ff74602f3e8",
      "mountPose": {
        "rollDegrees": 0,
        "scale": 1.0191
      },
      "trueSize": {
        "basis": "Gabe’s CURRENT print files (newest revision, 19 Dec 2026 intake), measured from each STL’s bounding box. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files, not pictures.",
        "parts": [
          {
            "part": "M072",
            "file": "02 Backings/New Hanger Fits - Review Before Printing/Frame sets - 2 mm seats - Dec 15/Frame sets/12 Mermaid/Mermaid - Frame.stl",
            "mm": [
              189.4,
              189.5,
              25.1
            ]
          },
          {
            "part": "M073",
            "file": "01 Products/Mermaid Baddie/Siren - Mermaid Baddie - Main Body PRINT!.stl",
            "mm": [
              135.1,
              135.5,
              17
            ]
          }
        ],
        "others": "M072"
      }
    },
    {
      "slot": 3,
      "name": "Pewter anatomical heart",
      "z": -1.7101,
      "y": 2.0675,
      "w": 0.11,
      "h": 0.14,
      "match": "partial",
      "parts": [
        [
          "M069",
          "pewter",
          0.012,
          90
        ]
      ],
      "poseEvidence": "The heart silhouette agrees with Whale’s identification. Its narrow cream rim and red liner are visual reconstructions.",
      "fileRevision": "SHA-256 matched Whale’s latest Drive check. The mounted revision is unverified.",
      "mount": [
        "oval",
        "red"
      ],
      "linerRim": "ivory",
      "mesh": "wall-03.glb",
      "source": {
        "M069": {}
      },
      "meshBytes": 398724,
      "meshSha256": "b6a3fab253a400a3a6d4d045432bd3039006f112fd580d7e6ab62840361c7c22",
      "mountPose": {
        "rollDegrees": -2,
        "scale": 0.9814
      },
      "trueSize": {
        "basis": "Gabe’s CURRENT print files (newest revision, 19 Dec 2026 intake), measured from each STL’s bounding box. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files, not pictures.",
        "parts": [
          {
            "part": "M069",
            "file": "01 Products/Heart in Frame/Anatomical Heart - Main Body - Flat Back PRINT!.stl",
            "mm": [
              120,
              69.7,
              41
            ]
          }
        ],
        "others": "keep",
        "note": "Parts not listed here have no print file (photo-matched rim or liner) and keep their current size."
      }
    },
    {
      "slot": 4,
      "name": "Jester Girl arched display",
      "z": -1.8966,
      "y": 2.1149,
      "w": 0.16,
      "h": 0.22,
      "match": "probable",
      "parts": [
        [
          "M064",
          "brass"
        ],
        [
          "M063",
          "charcoal",
          0.003
        ],
        [
          "M062",
          "pewter",
          0.012
        ]
      ],
      "poseEvidence": "The pointed frame, foot ledge and perched body match slot 04. The photograph is the source for the finish.",
      "fileRevision": "SHA-256 matched Whale’s latest Drive check. The mounted revision is unverified.",
      "mesh": "wall-04.glb",
      "source": {
        "M064": {},
        "M063": {},
        "M062": {}
      },
      "meshBytes": 1597500,
      "meshSha256": "e69008d88375f7de9a4e34e4bbc64283e33124b95f0d75e586d31644daa2f7c3",
      "mountPose": {
        "rollDegrees": 0,
        "scale": 0.9522
      },
      "trueSize": {
        "basis": "Gabe’s CURRENT print files (newest revision, 19 Dec 2026 intake), measured from each STL’s bounding box. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files, not pictures.",
        "parts": [
          {
            "part": "M064",
            "file": "01 Products/Jester Girl/Jester girl frame.stl",
            "mm": [
              150,
              216,
              42
            ],
            "note": "Jester Girl R3 is REVIEW ONLY in Gabe’s Print Index, so the newest frame not on hold (5 Dec) is used. Same outside size as R3."
          },
          {
            "part": "M063",
            "file": "01 Products/Jester Girl/Jester Girl Backing.stl",
            "mm": [
              127.7,
              204.5,
              1.8
            ],
            "note": "Newest backing not on hold (9 Dec); the R3 backing is REVIEW ONLY."
          },
          {
            "part": "M062",
            "file": "01 Products/Jester Girl/Jester Girl - Main Body PRINT!.stl",
            "mm": [
              101.1,
              185.8,
              64.5
            ]
          }
        ],
        "others": "M064"
      }
    },
    {
      "slot": 5,
      "name": "Pyramid Head main display",
      "z": -2.181,
      "y": 2.126,
      "w": 0.16,
      "h": 0.23,
      "match": "probable",
      "parts": [
        [
          "PyramidMainFrame",
          "pewter"
        ],
        [
          "PyramidMainBacking",
          "red",
          0.002
        ],
        [
          "PyramidMainBody",
          "charcoal",
          0.009
        ]
      ],
      "fileRevision": "December 15–16 PRINT STLs, verified by SHA-256. The latest build is shown at the likely historical mounting position.",
      "mesh": "wall-05.glb",
      "source": {
        "PyramidMainFrame": {},
        "PyramidMainBacking": {},
        "PyramidMainBody": {}
      },
      "meshBytes": 882860,
      "meshSha256": "9c26d210d0f413047e80bd45c65722c3132a704fbf9497ee9dc820db9e0dfddc",
      "mountPose": {
        "rollDegrees": 1,
        "scale": 1.0366
      },
      "trueSize": {
        "basis": "Gabe’s CURRENT print files (newest revision, 19 Dec 2026 intake), measured from each STL’s bounding box. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files, not pictures.",
        "parts": [
          {
            "part": "PyramidMainFrame",
            "file": "01 Products/Pyramid Head/Pyrmid Frame Main/Pyrmid Head Main Frame PRINT!.stl",
            "mm": [
              166.5,
              230.4,
              12
            ],
            "note": "The 8.30 mm keyhole frame is REVIEW ONLY in Gabe’s Print Index, so the newest frame not on hold (16 Dec PRINT!) is used. Same outside size."
          },
          {
            "part": "PyramidMainBacking",
            "file": "01 Products/Pyramid Head/Pyrmid Frame Main/90 Review - Orca plates and 8.30 mm fit/Pyramid Head - Backing - Made by Maya REVIEW.stl",
            "mm": [
              104.8,
              157.8,
              1.6
            ]
          },
          {
            "part": "PyramidMainBody",
            "file": "01 Products/Pyramid Head/Pyrmid Frame Main/Pyrid Head Main Body PRINT!.stl",
            "mm": [
              57.9,
              150.8,
              45.6
            ]
          }
        ],
        "others": "PyramidMainFrame"
      }
    },
    {
      "slot": 6,
      "name": "Moth Man winged relief",
      "z": -2.4312,
      "y": 2.1868,
      "w": 0.2,
      "h": 0.22,
      "match": "partial",
      "parts": [
        [
          "M067",
          "pewter"
        ],
        [
          "M068",
          "charcoal",
          0.012
        ],
        [
          "M066",
          "red",
          0.0345,
          0,
          {
            "x": -0.0089,
            "y": 0.0137,
            "yaw": -29
          }
        ],
        [
          "M066",
          "red",
          0.0344,
          0,
          {
            "x": 0.0094,
            "y": 0.0135,
            "yaw": 29
          }
        ]
      ],
      "poseEvidence": "Eyes positioned from measured centers in the M068 mesh. The red finish and liner come from the photo. Physical eye fit and 0.8 mm socket depth are not verified.",
      "fileRevision": "SHA-256 matched Whale’s latest Drive check. The mounted revision is unverified.",
      "mount": [
        "oval",
        "red"
      ],
      "mesh": "wall-06.glb",
      "source": {
        "M067": {},
        "M068": {},
        "M066": {}
      },
      "meshBytes": 1226720,
      "meshSha256": "2b23945ded09bd3f8c3c0e225cb317f0bd5a6e047c813960e9be2ab2481ec5bf",
      "mountPose": {
        "rollDegrees": 0,
        "scale": 0.9668
      },
      "trueSize": {
        "basis": "Gabe’s CURRENT print files (newest revision, 19 Dec 2026 intake), measured from each STL’s bounding box. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files, not pictures.",
        "parts": [
          {
            "part": "M067",
            "file": "02 Backings/New Hanger Fits - Review Before Printing/Frame sets - 2 mm seats - Dec 15/Frame sets/14 Moth Man/Moth Man - Frame.stl",
            "mm": [
              176.3,
              178.1,
              27.2
            ]
          },
          {
            "part": "M068",
            "file": "01 Products/Moth Man Mayhem/Moth Man Mayhem - Main Body PRINT!.stl",
            "mm": [
              152.5,
              118.1,
              56.3
            ]
          }
        ],
        "follow": {
          "M066": "M068"
        },
        "others": "M067"
      }
    },
    {
      "slot": 7,
      "name": "Large embossed gold plaque",
      "z": -2.738,
      "y": 2.15,
      "w": 0.325,
      "h": 0.335
    },
    {
      "slot": 8,
      "name": "Gold Gothic arch display",
      "z": -3.063,
      "y": 2.095,
      "w": 0.175,
      "h": 0.235
    },
    {
      "slot": 9,
      "name": "Gold horizontal flourish",
      "z": -2.184,
      "y": 2.318,
      "w": 0.765,
      "h": 0.175
    },
    {
      "slot": 10,
      "name": "Three spine reliefs",
      "z": -1.622222,
      "y": 1.8343,
      "w": 0.25,
      "h": 0.26,
      "match": "partial",
      "parts": [
        [
          "M085",
          "ivory",
          0.014
        ]
      ],
      "mount": [
        "rectangle",
        "charcoal"
      ],
      "mesh": "wall-10.glb",
      "source": {
        "M085": {}
      },
      "meshBytes": 359960,
      "meshSha256": "992c0d760878ce4fdcedd64654089b0cf05b5cdaa323078f08c2546d3368adf8",
      "mountPose": {
        "rollDegrees": 0,
        "scale": 1.0188
      },
      "poseEvidence": "Registered against the full Aholo capture and X5. Nudged only as needed to leave clearance between measured mesh silhouettes. Nudged to leave clearance between neighboring print silhouettes.",
      "trueSize": {
        "status": "no print file yet",
        "note": "The relief mesh (M085) matches “Spine - three views together.stl” (142.3 x 189.6 x 31.0 mm), but that file is not marked CURRENT in the 19 Dec intake (role unclear), so the photo-fitted size stays."
      }
    },
    {
      "slot": 11,
      "name": "Seated Blob relief",
      "z": -1.8473,
      "y": 1.8611,
      "w": 0.17,
      "h": 0.24,
      "match": "strong",
      "parts": [
        [
          "M036",
          "gold"
        ],
        [
          "M035",
          "ivory",
          0.014,
          0
        ]
      ],
      "mount": [
        "oval",
        "navy"
      ],
      "mesh": "wall-11.glb",
      "source": {
        "M036": {},
        "M035": {}
      },
      "meshBytes": 746712,
      "meshSha256": "690386299c7f45cb224c70bd729a58bfed3d1376d5afcd22fd696ce9ce46851d",
      "mountPose": {
        "rollDegrees": 1,
        "scale": 0.9899
      },
      "trueSize": {
        "basis": "Gabe’s CURRENT print files (newest revision, 19 Dec 2026 intake), measured from each STL’s bounding box. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files, not pictures.",
        "parts": [
          {
            "part": "M036",
            "file": "02 Backings/New Hanger Fits - Review Before Printing/Frame sets - 2 mm seats - Dec 15/Frame sets/03 Blob Anatomical Heart/Blob Anatomical Heart - Frame.stl",
            "mm": [
              143.7,
              243.4,
              23.4
            ]
          },
          {
            "part": "M035",
            "file": "01 Products/Blob/Zhdun - Blob - Main Body - Flat Back PRINT!.stl",
            "mm": [
              95,
              125.8,
              54.2
            ]
          }
        ],
        "others": "M036"
      }
    },
    {
      "slot": 12,
      "name": "Great Knife frame and backing",
      "z": -2.1836,
      "y": 1.9292,
      "w": 0.25,
      "h": 0.11,
      "match": "partial",
      "parts": [
        [
          "GreatKnifeFrame",
          "pewter"
        ],
        [
          "GreatKnifeBacking",
          "red",
          0.002
        ]
      ],
      "fileRevision": "December 15–16 PRINT STLs, verified by SHA-256. Frame bytes match the high-keyhole review file. The visible blade insert still needs its source file.",
      "mesh": "wall-12.glb",
      "source": {
        "GreatKnifeFrame": {},
        "GreatKnifeBacking": {}
      },
      "meshBytes": 874724,
      "meshSha256": "6cef02108decc0f2bf9b012729b333017f77ddb54dd6ea0d7f3955b14d11d630",
      "mountPose": {
        "rollDegrees": -1,
        "scale": 0.9847
      },
      "trueSize": {
        "basis": "Gabe’s CURRENT print files (newest revision, 19 Dec 2026 intake), measured from each STL’s bounding box. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files, not pictures.",
        "parts": [
          {
            "part": "GreatKnifeFrame",
            "file": "02 Backings/New Hanger Fits - Review Before Printing/Frame sets - 2 mm seats - Dec 15/Frame sets/16 Pyramid Head - Great Sword display/Pyramid Head - Great Sword display - Frame.stl",
            "mm": [
              247,
              105.2,
              23.8
            ],
            "note": "Great Knife Revision D is REVIEW ONLY in Gabe’s Print Index, so the newest frame not on hold (15 Dec set) is used. Same width and height as Rev D; the shown mesh keeps its 10 mm depth."
          },
          {
            "part": "GreatKnifeBacking",
            "file": "01 Products/Pyramid Head/Pyrmid Great Knife/Pyrmid Head Great Knife Backing PRINT.stl",
            "mm": [
              220.8,
              61.2,
              1.6
            ],
            "note": "Newest backing not on hold (16 Dec production-labeled backing); the Rev D backing is REVIEW ONLY."
          }
        ],
        "others": "GreatKnifeFrame"
      }
    },
    {
      "slot": 13,
      "name": "Werewolf skull frame",
      "z": -2.042054,
      "y": 1.751754,
      "w": 0.19,
      "h": 0.22,
      "match": "strong",
      "parts": [
        [
          "M030",
          "charcoal"
        ],
        [
          "M028",
          "ivory",
          0.014,
          180
        ]
      ],
      "mount": [
        "rectangle",
        "red"
      ],
      "mesh": "wall-13.glb",
      "source": {
        "M030": {},
        "M028": {}
      },
      "meshBytes": 731368,
      "meshSha256": "95026a041934892b15e07b10b66b25ed661dfd03cac350110e5c82abdafadb41",
      "mountPose": {
        "rollDegrees": 1,
        "scale": 1.0539
      },
      "poseEvidence": "Registered against the full Aholo capture and X5. Nudged only as needed to leave clearance between measured mesh silhouettes. Nudged to leave clearance between neighboring print silhouettes.",
      "trueSize": {
        "basis": "Gabe’s CURRENT print files (newest revision, 19 Dec 2026 intake), measured from each STL’s bounding box. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files, not pictures.",
        "parts": [
          {
            "part": "M030",
            "file": "02 Backings/New Hanger Fits - Review Before Printing/Frame sets - 2 mm seats - Dec 15/Frame sets/22 Werewolf - crest/Werewolf - crest - Frame.stl",
            "mm": [
              195.3,
              202.2,
              42
            ]
          },
          {
            "part": "M028",
            "file": "01 Products/Werewolf/Werewolf Skull - Main Body - Open Jaw PRINT!.stl",
            "mm": [
              110,
              110.5,
              45.6
            ]
          }
        ],
        "others": "M030"
      }
    },
    {
      "slot": 14,
      "name": "Vampire skull frame",
      "z": -2.305483,
      "y": 1.740075,
      "w": 0.19,
      "h": 0.2,
      "match": "strong",
      "parts": [
        [
          "M026",
          "charcoal"
        ],
        [
          "M025",
          "ivory",
          0.014,
          180
        ]
      ],
      "mount": [
        "rectangle",
        "red"
      ],
      "poseEvidence": "Matched to the store’s straight-on photograph of this wall. The current Aholo capture does not show the mounted Vampire frame.",
      "mesh": "wall-14.glb",
      "source": {
        "M026": {},
        "M025": {}
      },
      "meshBytes": 733680,
      "meshSha256": "69446d4e618cf63af00b2223a5faaf9fd1cd9e78ae222aada72a156950c77116",
      "mounted": false,
      "mountEvidence": "Not mounted on 15 Dec 2026: absent in X5 063/064/067 (00:17-00:19) and in the Aholo splat. It WAS mounted on 14 Dec (IMG_2667 2 at 15:33 and IMG_2683 at 17:27 show two red square skull frames; this one at z~-2.31). Current state after 15 Dec unknown. Green-wall pass 19 Dec 2026.",
      "mountPose": {
        "rollDegrees": -0.02,
        "scale": 0.90451
      }
    },
    {
      "slot": 15,
      "name": "Gilded hippo relief",
      "z": -2.4326,
      "y": 1.9775,
      "w": 0.18,
      "h": 0.2,
      "match": "strong",
      "parts": [
        [
          "M099",
          "gold"
        ],
        [
          "M098",
          "brass",
          0.012,
          180
        ]
      ],
      "mount": [
        "oval",
        "navy"
      ],
      "mesh": "wall-15.glb",
      "source": {
        "M099": {},
        "M098": {}
      },
      "meshBytes": 758144,
      "meshSha256": "3a33eb4bbde66798ab93b282529a49553869c94ec0f2fd0ec6cd4b31cf3b2a56",
      "mountPose": {
        "rollDegrees": 0,
        "scale": 1.0464
      },
      "trueSize": {
        "basis": "Gabe’s CURRENT print files (newest revision, 19 Dec 2026 intake), measured from each STL’s bounding box. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files, not pictures.",
        "parts": [
          {
            "part": "M099",
            "file": "02 Backings/New Hanger Fits - Review Before Printing/Frame sets - 2 mm seats - Dec 15/Frame sets/08 Hippo/Hippo - Frame.stl",
            "mm": [
              176.3,
              178.1,
              25.2
            ]
          },
          {
            "part": "M098",
            "file": "01 Products/Hippo in Frame/Hippo - Main Body - Head and Front Feet PRINT!.stl",
            "mm": [
              109.8,
              118.1,
              92.1
            ]
          }
        ],
        "others": "M099"
      }
    },
    {
      "slot": 16,
      "name": "Copper beetle oval",
      "z": -2.5721,
      "y": 1.8088,
      "w": 0.12,
      "h": 0.15,
      "match": "partial",
      "parts": [
        [
          "M006",
          "charcoal",
          0.01,
          180
        ]
      ],
      "poseEvidence": "Beetle body matches the photographed relief. Its plain, pale oval rim is distinct from the ornate M004/M005 frames.",
      "fileRevision": "SHA-256 matched Whale’s latest Drive check. The mounted revision is unverified.",
      "mount": [
        "oval",
        "bronze"
      ],
      "linerRim": "ivory",
      "linerScale": 0.97,
      "mesh": "wall-16.glb",
      "source": {
        "M006": {}
      },
      "meshBytes": 396836,
      "meshSha256": "50d2535d886f733348a3043f4e68578c4ba0f635468b76e1095842c2ff789b77",
      "mountPose": {
        "rollDegrees": 3,
        "scale": 1.0114
      },
      "trueSize": {
        "basis": "Gabe’s CURRENT print files (newest revision, 19 Dec 2026 intake), measured from each STL’s bounding box. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files, not pictures.",
        "parts": [
          {
            "part": "M006",
            "file": "01 Products/Beetle in Frame/Beetle - Main Body PRINT!.stl",
            "mm": [
              77.5,
              120,
              36.7
            ]
          }
        ],
        "others": "keep",
        "note": "Parts not listed here have no print file (photo-matched rim or liner) and keep their current size."
      }
    },
    {
      "slot": 17,
      "name": "Octopus relief",
      "z": -2.779,
      "y": 1.8638,
      "w": 0.17,
      "h": 0.19,
      "match": "strong",
      "parts": [
        [
          "M074",
          "gold"
        ],
        [
          "M075",
          "pewter",
          0.012
        ]
      ],
      "mount": [
        "oval",
        "navy"
      ],
      "mesh": "wall-17.glb",
      "source": {
        "M074": {},
        "M075": {}
      },
      "meshBytes": 890804,
      "meshSha256": "c469d22b6dc314443d21a9d45c3145e6a4db90e0e5817a147078ae0afea4f30d",
      "mountPose": {
        "rollDegrees": 0,
        "scale": 1.0113
      },
      "trueSize": {
        "basis": "Gabe’s CURRENT print files (newest revision, 19 Dec 2026 intake), measured from each STL’s bounding box. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files, not pictures.",
        "parts": [
          {
            "part": "M074",
            "file": "02 Backings/New Hanger Fits - Review Before Printing/Frame sets - 2 mm seats - Dec 15/Frame sets/15 Octopus/Octopus - Frame.stl",
            "mm": [
              170,
              170,
              18.7
            ]
          },
          {
            "part": "M075",
            "file": "01 Products/Octopus/Octopus - Main Body PRINT!.stl",
            "mm": [
              108.8,
              105.2,
              26.2
            ]
          }
        ],
        "others": "M074"
      }
    },
    {
      "slot": 18,
      "name": "Gold-framed beetle",
      "z": -2.9867,
      "y": 1.7839,
      "w": 0.19,
      "h": 0.21,
      "match": "strong",
      "parts": [
        [
          "M005",
          "gold"
        ],
        [
          "M006",
          "bronze",
          0.014
        ]
      ],
      "mount": [
        "oval",
        "dark green"
      ],
      "mesh": "wall-18.glb",
      "source": {
        "M005": {},
        "M006": {}
      },
      "meshBytes": 542732,
      "meshSha256": "e2e303b863e995b4cff0709276e734fe3175f268a516ca2c98236d28d3e1860e",
      "mountPose": {
        "rollDegrees": 5,
        "scale": 1.0255
      },
      "trueSize": {
        "basis": "Gabe’s CURRENT print files (newest revision, 19 Dec 2026 intake), measured from each STL’s bounding box. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files, not pictures.",
        "parts": [
          {
            "part": "M005",
            "file": "02 Backings/New Hanger Fits - Review Before Printing/Frame sets - 2 mm seats - Dec 15/Frame sets/01 Beetle - 15 mm rim/Beetle - 15 mm rim - Frame.stl",
            "mm": [
              208.2,
              260.5,
              25.2
            ]
          },
          {
            "part": "M006",
            "file": "01 Products/Beetle in Frame/Beetle - Main Body PRINT!.stl",
            "mm": [
              77.5,
              120,
              36.7
            ]
          }
        ],
        "others": "M005"
      }
    },
    {
      "slot": 19,
      "name": "Ivory serpent oval",
      "z": -1.365278,
      "y": 1.7613,
      "w": 0.26,
      "h": 0.36,
      "match": "strong",
      "parts": [
        [
          "SnakeOriginalBacking",
          "charcoal",
          0,
          90,
          {
            "scale": 0.87
          }
        ],
        [
          "SnakeOriginalRelief",
          "ivory",
          0.003,
          90,
          {
            "y": 0.0045,
            "scale": 0.92
          }
        ],
        [
          "SnakeFrameM011",
          "gold",
          0,
          0,
          {
            "scale": 0.6595,
            "faceLimit": 55000
          }
        ]
      ],
      "fileRevision": "Gabe’s whole sNAKE STL supplies the backing and relief. The native M011 STL supplies the ornate frame.",
      "poseEvidence": "The mounted photograph matches M011’s center crest, hooked top corners, side scrolls and pointed base. The display preserves the print meshes’ proportions. Nudged to leave clearance between neighboring print silhouettes.",
      "mountPose": {
        "rollDegrees": 2,
        "scale": 1.0037
      },
      "mesh": "wall-19.glb",
      "source": {
        "SnakeOriginalBacking": {},
        "SnakeOriginalRelief": {},
        "SnakeFrameM011": {}
      },
      "meshBytes": 1752740,
      "meshSha256": "b19e2857abaad9bfc2837ea315b2fd6c7aeb0e587e9a8e5fa94dbf79398ce4ee",
      "trueSize": {
        "basis": "Gabe’s CURRENT print files (newest revision, 19 Dec 2026 intake), measured from each STL’s bounding box. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files, not pictures.",
        "parts": [
          {
            "part": "SnakeFrameM011",
            "file": "02 Backings/New Hanger Fits - Review Before Printing/Frame sets - 2 mm seats - Dec 15/Frame sets/11 Medusa - standard oval/Medusa - standard oval - Frame.stl",
            "mm": [
              160.3,
              230.4,
              16
            ],
            "note": "The frame mesh is Gabe’s M011 standard Medusa oval; its CURRENT file is 160.3 x 230.4 mm. The snake backing and relief (whole sNAKE.stl, not marked CURRENT) scale with the frame, which puts the relief at the snake file’s own size."
          }
        ],
        "others": "SnakeFrameM011"
      }
    },
    {
      "slot": 20,
      "name": "Pink squid relief",
      "z": -1.444,
      "y": 1.4159,
      "w": 0.13,
      "h": 0.2,
      "match": "probable",
      "parts": [
        [
          "M095",
          "gold"
        ],
        [
          "M094",
          "terracotta",
          0.011,
          0
        ]
      ],
      "poseEvidence": "The elongated mantle and tentacles match slot 20. The dark liner is reconstructed from the photo.",
      "fileRevision": "SHA-256 matched Whale’s latest Drive check. The mounted revision is unverified.",
      "mount": [
        "oval",
        "charcoal"
      ],
      "linerScale": 0.71,
      "mesh": "wall-20.glb",
      "source": {
        "M095": {},
        "M094": {}
      },
      "meshBytes": 764832,
      "meshSha256": "e6f4aa3012b557552d6444a47a9f6e91eb0bb3f255c7a3eb9dde6f3260570750",
      "mountPose": {
        "rollDegrees": 2,
        "scale": 1.4491
      },
      "trueSize": {
        "basis": "Gabe’s CURRENT print files (newest revision, 19 Dec 2026 intake), measured from each STL’s bounding box. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files, not pictures.",
        "parts": [
          {
            "part": "M095",
            "file": "02 Backings/New Hanger Fits - Review Before Printing/Frame sets - 2 mm seats - Dec 15/Frame sets/18 Squid/Squid - Frame.stl",
            "mm": [
              183.1,
              209.9,
              21.6
            ]
          },
          {
            "part": "M094",
            "file": "01 Products/Squid/Squid - Main Body PRINT!.stl",
            "mm": [
              87.4,
              175.8,
              54.8
            ]
          }
        ],
        "others": "M095"
      }
    },
    {
      "slot": 21,
      "name": "Single spine in ornate frame",
      "z": -1.610608,
      "y": 1.556047,
      "w": 0.13,
      "h": 0.23,
      "match": "strong",
      "parts": [
        [
          "M090",
          "charcoal"
        ],
        [
          "M086",
          "bone",
          0.014
        ]
      ],
      "mount": [
        "oval",
        "red"
      ],
      "mesh": "wall-21.glb",
      "source": {
        "M090": {},
        "M086": {}
      },
      "meshBytes": 729044,
      "meshSha256": "a436dd650947d4233949f84f8e00e210ad2698489e153d05e0fb3107646a7926",
      "mountPose": {
        "rollDegrees": -3,
        "scale": 1.0752
      },
      "poseEvidence": "Registered against the full Aholo capture and X5. Nudged only as needed to leave clearance between measured mesh silhouettes. Nudged to leave clearance between neighboring print silhouettes.",
      "trueSize": {
        "basis": "Gabe’s CURRENT print files (newest revision, 19 Dec 2026 intake), measured from each STL’s bounding box. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files, not pictures.",
        "parts": [
          {
            "part": "M090",
            "file": "01 Products/Beauty of Spine/LARGE 3 view/Spine - ornate frame with spine inside.stl",
            "mm": [
              118.5,
              238.6,
              25.6
            ],
            "note": "The CURRENT spine file is the frame with the spine inside, so the spine scales with the frame."
          }
        ],
        "others": "M090"
      }
    },
    {
      "slot": 22,
      "name": "Graboid keepsake",
      "z": -1.839659,
      "y": 1.633934,
      "w": 0.16,
      "h": 0.16,
      "match": "probable",
      "parts": [
        [
          "M001",
          "gold"
        ],
        [
          "M002",
          "red",
          0.003
        ],
        [
          "M003",
          "charcoal",
          0.012
        ]
      ],
      "poseEvidence": "The projecting sculpted relief matches Whale’s candidate. The newest reachable frame and sculpture are shown for visual comparison. Production locks, fit and the version mounted in this photo are unverified. Nudged to leave clearance between neighboring print silhouettes.",
      "fileRevision": "Current M001 df54117b / M002 e84b7303 / M003 1f73cc21, checksum verified.",
      "mesh": "wall-22.glb",
      "source": {
        "M001": {},
        "M002": {},
        "M003": {}
      },
      "meshBytes": 890528,
      "meshSha256": "7b58dab77e10310ec7afa587b801912daed7fbbe9e49d38a138a549a5f1a3c25",
      "mountPose": {
        "rollDegrees": 0,
        "scale": 1.0469
      },
      "trueSize": {
        "basis": "Gabe’s CURRENT print files (newest revision, 19 Dec 2026 intake), measured from each STL’s bounding box. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files, not pictures.",
        "parts": [
          {
            "part": "M001",
            "file": "01 Products/Graboid Keepsake/Graboid Frame OG.stl",
            "mm": [
              161.5,
              161.5,
              10.3
            ],
            "note": "Gabe’s Print Index puts the Graboid keepsake frame and backing on HOLD; the 17 Dec REVIEW ONLY frame is skipped and the newest frame not on hold (16 Dec OG) is used. Same outside size."
          },
          {
            "part": "M003",
            "file": "01 Products/Graboid Keepsake/Graboid Keepsake - Main Body - Thick Fangs PRINT!.stl",
            "mm": [
              97,
              92,
              136.3
            ],
            "note": "The mesh shown before was magnet-sized (Graboid Magnet PRINT.stl, 67.4 x 63.9 x 94.8 mm)."
          }
        ],
        "others": "M001",
        "note": "Every Graboid keepsake backing is on HOLD (Print Index), so the backing scales with the frame."
      }
    },
    {
      "slot": 23,
      "name": "Anatomical heart relief",
      "z": -1.764432,
      "y": 1.433919,
      "w": 0.15,
      "h": 0.2,
      "match": "partial",
      "parts": [
        [
          "M069",
          "terracotta",
          0.012,
          90
        ]
      ],
      "mount": [
        "oval",
        "charcoal"
      ],
      "poseEvidence": "Heart sculpt from the current reachable source. The dark backing and plain brass rim are photo-based. The ornate frame source is unverified. Nudged to leave clearance between neighboring print silhouettes.",
      "fileRevision": "SHA-256 matched Whale’s latest Drive check. The mounted revision is unverified.",
      "linerRim": "brass",
      "mesh": "wall-23.glb",
      "source": {
        "M069": {}
      },
      "meshBytes": 398732,
      "meshSha256": "123ca0cdc9a25dea7a37fa90378fce8c6da2b7c457f28be479e6ecbc513cc2cd",
      "mountPose": {
        "rollDegrees": -4,
        "scale": 1.1921
      },
      "trueSize": {
        "basis": "Gabe’s CURRENT print files (newest revision, 19 Dec 2026 intake), measured from each STL’s bounding box. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files, not pictures.",
        "parts": [
          {
            "part": "M069",
            "file": "01 Products/Heart in Frame/Anatomical Heart - Main Body - Flat Back PRINT!.stl",
            "mm": [
              120,
              69.7,
              41
            ]
          }
        ],
        "others": "keep",
        "note": "Parts not listed here have no print file (photo-matched rim or liner) and keep their current size."
      }
    },
    {
      "slot": 24,
      "name": "Medusa relief",
      "z": -2.039246,
      "y": 1.517746,
      "w": 0.19,
      "h": 0.24,
      "match": "probable",
      "parts": [
        [
          "M011",
          "gold"
        ],
        [
          "M012",
          "ivory",
          0.013,
          180
        ]
      ],
      "mount": [
        "oval",
        "charcoal"
      ],
      "mesh": "wall-24.glb",
      "source": {
        "M011": {},
        "M012": {}
      },
      "meshBytes": 1718464,
      "meshSha256": "1c9b12cf701c507af097cf9cd2d522f7a21d1aa1494f5a8cd718b6c8036f5005",
      "mountPose": {
        "rollDegrees": -2,
        "scale": 0.9858
      },
      "poseEvidence": "Registered against the full Aholo capture and X5. Nudged only as needed to leave clearance between measured mesh silhouettes. Nudged to leave clearance between neighboring print silhouettes.",
      "trueSize": {
        "basis": "Gabe’s CURRENT print files (newest revision, 19 Dec 2026 intake), measured from each STL’s bounding box. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files, not pictures.",
        "parts": [
          {
            "part": "M011",
            "file": "02 Backings/New Hanger Fits - Review Before Printing/Frame sets - 2 mm seats - Dec 15/Frame sets/11 Medusa - standard oval/Medusa - standard oval - Frame.stl",
            "mm": [
              160.3,
              230.4,
              16
            ]
          },
          {
            "part": "M012",
            "file": "01 Products/Medusa/Medusa - alternate snake hair bust.stl",
            "mm": [
              68,
              118.3,
              54.4
            ]
          }
        ],
        "others": "M011"
      }
    },
    {
      "slot": 25,
      "name": "Black anatomical heart in red-lined oval",
      "z": -2.2871,
      "y": 1.5072,
      "w": 0.16,
      "h": 0.23,
      "match": "strong",
      "parts": [
        [
          "HeartPrintFrame",
          "charcoal"
        ],
        [
          "HeartPrintFlatBack",
          "charcoal",
          0.008,
          90
        ]
      ],
      "mount": [
        "oval",
        "red"
      ],
      "linerScale": 0.74,
      "poseEvidence": "The product photo and wall crop agree on the oval with top and bottom flourishes, red liner, and upward-protruding artery openings. The liner is photo-based; the mounted file revision remains unverified.",
      "fileRevision": "Gabe’s Heart in Frame production folder. The frame and flat-back heart STL checksums were verified.",
      "mesh": "wall-25.glb",
      "source": {
        "HeartPrintFrame": {},
        "HeartPrintFlatBack": {}
      },
      "meshBytes": 762640,
      "meshSha256": "f245cc2fe6ede2a8b910d3e03100c140ad38c5b001e6fd44528ea4d3bf9d2ba3",
      "mountPose": {
        "rollDegrees": 0,
        "scale": 1.0682
      },
      "trueSize": {
        "basis": "Gabe’s CURRENT print files (newest revision, 19 Dec 2026 intake), measured from each STL’s bounding box. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files, not pictures.",
        "parts": [
          {
            "part": "HeartPrintFrame",
            "file": "01 Products/Heart in Frame/90 Review - Anatomical Heart - added depth/Anatomical Heart - Frame.stl",
            "mm": [
              143.7,
              243.4,
              23.4
            ]
          },
          {
            "part": "HeartPrintFlatBack",
            "file": "01 Products/Heart in Frame/Anatomical Heart - Main Body - Flat Back PRINT!.stl",
            "mm": [
              120,
              69.7,
              41
            ]
          }
        ],
        "others": "HeartPrintFrame"
      }
    },
    {
      "slot": 26,
      "name": "Purple-framed cat skull",
      "z": -2.506027,
      "y": 1.573677,
      "w": 0.15,
      "h": 0.16,
      "match": "strong",
      "parts": [
        [
          "M102",
          "purple"
        ],
        [
          "M103",
          "ivory",
          0.012,
          180
        ]
      ],
      "mount": [
        "rectangle",
        "charcoal"
      ],
      "mesh": "wall-26.glb",
      "source": {
        "M102": {},
        "M103": {}
      },
      "meshBytes": 751792,
      "meshSha256": "1896b5a574ce7090db7787fdc3a962d3d045a4feb5fea29cfce2399e0c9d0be2",
      "mountPose": {
        "rollDegrees": -1,
        "scale": 1.0496
      },
      "poseEvidence": "Registered against the full Aholo capture and X5. Nudged only as needed to leave clearance between measured mesh silhouettes. Nudged to leave clearance between neighboring print silhouettes.",
      "trueSize": {
        "basis": "Gabe’s CURRENT print files (newest revision, 19 Dec 2026 intake), measured from each STL’s bounding box. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files, not pictures.",
        "parts": [
          {
            "part": "M102",
            "file": "02 Backings/New Hanger Fits - Review Before Printing/Frame sets - 2 mm seats - Dec 15/Frame sets/04 Cat Skull/Cat Skull - Frame.stl",
            "mm": [
              155.2,
              162.1,
              24.4
            ]
          },
          {
            "part": "M103",
            "file": "01 Products/Cat Skull Frame/Cat Skull - Main Body PRINT!.stl",
            "mm": [
              100,
              90.8,
              58.9
            ]
          }
        ],
        "others": "M102"
      }
    },
    {
      "slot": 27,
      "name": "Raven skull display candidate",
      "z": -2.664673,
      "y": 1.543823,
      "w": 0.1,
      "h": 0.15,
      "match": "probable",
      "parts": [
        [
          "M031",
          "brass",
          0,
          90
        ],
        [
          "M033",
          "charcoal",
          0.002
        ],
        [
          "M032",
          "ivory",
          0.009,
          180
        ]
      ],
      "poseEvidence": "Whale identified a possible Raven Skull. The light bulbous relief and oval support are consistent. The dim crop limits confirmation of the mounted variant. Nudged to leave clearance between neighboring print silhouettes.",
      "fileRevision": "SHA-256 matched Whale’s latest Drive check. The mounted revision is unverified.",
      "mesh": "wall-27.glb",
      "source": {
        "M031": {},
        "M033": {},
        "M032": {}
      },
      "meshBytes": 2483572,
      "meshSha256": "1fe7b37703bbc3423afe77867b79136627e803034de8ae11d54ffcd2e8dd7628",
      "mountPose": {
        "rollDegrees": -5,
        "scale": 1.341
      },
      "trueSize": {
        "basis": "Gabe’s CURRENT print files (newest revision, 19 Dec 2026 intake), measured from each STL’s bounding box. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files, not pictures.",
        "parts": [
          {
            "part": "M031",
            "file": "01 Products/Raven Skull in Frame/raven skull frame.stl",
            "mm": [
              126.6,
              133.2,
              12
            ]
          },
          {
            "part": "M033",
            "file": "01 Products/Raven Skull/Raven Skull - Oval - Backing - Standardized v1.stl",
            "mm": [
              130.8,
              101.1,
              1.8
            ]
          },
          {
            "part": "M032",
            "file": "01 Products/Raven Skull in Frame/Raven Skull - Main Body PRINT!.stl",
            "mm": [
              46.1,
              106.9,
              52.4
            ]
          }
        ],
        "others": "M031"
      }
    },
    {
      "slot": 28,
      "name": "Five-petal relief",
      "z": -2.8018,
      "y": 1.6472,
      "w": 0.15,
      "h": 0.17
    },
    {
      "slot": 29,
      "name": "Medusa Duck in baroque oval",
      "z": -2.875,
      "y": 1.444,
      "w": 0.19,
      "h": 0.24,
      "match": "strong",
      "parts": [
        [
          "MedusaDuckPreviewFrame",
          "gold"
        ],
        [
          "MedusaDuckPreviewSculpture",
          "bronze",
          0.008,
          0,
          {
            "scale": 1.24
          }
        ]
      ],
      "mount": [
        "oval",
        "charcoal"
      ],
      "linerScale": 0.7,
      "poseEvidence": "The frame’s pointed flourishes, snake curls, duck bill and body match the numbered wall photograph. Finish, relative sizing and backing are matched to the photograph. Nudged to leave clearance between neighboring print silhouettes.",
      "fileRevision": "Gabe’s linked frame and sculpture preview 3MFs. The installed production revision remains unverified.",
      "mesh": "wall-29.glb",
      "source": {
        "MedusaDuckPreviewFrame": {},
        "MedusaDuckPreviewSculpture": {}
      },
      "meshBytes": 764656,
      "meshSha256": "1b11946154bebd68af3538b0dd3b8f12a4b66eb159f312dd9a84e6168310b1b5",
      "mountPose": {
        "rollDegrees": 2,
        "scale": 1.0509
      },
      "trueSize": {
        "status": "no print file yet",
        "note": "The Medusa Duck frame and sculpture come from Gabe’s preview 3MFs; no CURRENT Medusa Duck STL is in the 19 Dec intake."
      }
    },
    {
      "slot": 30,
      "name": "Angular wolf emblem",
      "z": -3.008,
      "y": 1.565,
      "w": 0.16,
      "h": 0.16,
      "poseEvidence": "The forehead, cheek blades and pointed snout match IMG_2667 and X5. The outer rim and red liner are photo-derived. Nudged to leave clearance between neighboring print silhouettes.",
      "match": "partial",
      "parts": [
        [
          "M029",
          "ivory",
          0.011,
          180
        ]
      ],
      "mount": [
        "oval",
        "red"
      ],
      "linerScale": 0.91,
      "linerRim": "charcoal",
      "fileRevision": "Werewolf M029 original STL verified from Drive.",
      "mesh": "wall-30.glb",
      "source": {
        "M029": {}
      },
      "meshBytes": 50184,
      "meshSha256": "961705d3562ca654527e55cabecf0b7a8a5c038da41996ac12cc43646f738d6b",
      "mountPose": {
        "rollDegrees": 0,
        "scale": 1.0533
      },
      "trueSize": {
        "status": "no print file yet",
        "note": "The emblem mesh (M029) matches “Werewolf Skull - angular wolf emblem.stl” (47.3 x 36.9 x 26.9 mm), but the 19 Dec intake marks that file REFERENCE (closest match only), not CURRENT, so the photo-fitted size stays."
      }
    },
    {
      "slot": 31,
      "name": "Gold corner scroll, top-left",
      "z": -1.17,
      "y": 2.205,
      "w": 0.39,
      "h": 0.39,
      "depth": 0.02,
      "finish": "gold",
      "contents": "L-shaped acanthus corner ornament (arms go right and down)",
      "poseEvidence": "Green-wall pass 19 Dec 2026: measured from X5 IMG_20261215_001922_00_067.jpg, X5 IMG_20261215_001750_00_063.jpg; +/-0.015 m. depth estimated"
    },
    {
      "slot": 32,
      "name": "Gold corner scroll, top-right",
      "z": -3.14,
      "y": 2.2125,
      "w": 0.41,
      "h": 0.375,
      "depth": 0.02,
      "finish": "gold",
      "contents": "L-shaped acanthus corner ornament (arms go left and down), mirror of slot 31",
      "poseEvidence": "Green-wall pass 19 Dec 2026: measured from X5 IMG_20261215_001922_00_067.jpg, X5 IMG_20261215_001750_00_063.jpg; +/-0.015 m. depth estimated"
    },
    {
      "slot": 33,
      "name": "Gold corner scroll, bottom-left",
      "z": -1.195,
      "y": 0.7525,
      "w": 0.41,
      "h": 0.365,
      "depth": 0.02,
      "finish": "gold",
      "contents": "L-shaped acanthus corner ornament (bottom-left of the gallery)",
      "poseEvidence": "Green-wall pass 19 Dec 2026: measured from Aholo splat workshop-purple-led-exact.spz (orthographic), X5 IMG_20261215_001814_00_064.jpg, X5 IMG_20261215_001922_00_067.jpg; +/-0.03 m. partly hidden behind the rib-cage piece in 067; splat used"
    },
    {
      "slot": 34,
      "name": "Gold corner scroll, bottom-right",
      "z": -3.085,
      "y": 0.7525,
      "w": 0.39,
      "h": 0.335,
      "depth": 0.02,
      "finish": "gold",
      "contents": "L-shaped acanthus corner ornament (bottom-right)",
      "poseEvidence": "Green-wall pass 19 Dec 2026: measured from Aholo splat workshop-purple-led-exact.spz (orthographic), X5 IMG_20261215_001922_00_067.jpg; +/-0.03 m."
    },
    {
      "slot": 35,
      "name": "Gold horizontal flourish, bottom",
      "z": -2.1975,
      "y": 0.6325,
      "w": 0.755,
      "h": 0.135,
      "depth": 0.02,
      "finish": "gold",
      "contents": "acanthus flourish, like slot 9 (top)",
      "poseEvidence": "Green-wall pass 19 Dec 2026: measured from Aholo splat workshop-purple-led-exact.spz (orthographic), X5 IMG_20261215_001814_00_064.jpg; +/-0.03 m. left part hidden behind the carved chair in 067"
    },
    {
      "slot": 36,
      "name": "Gold cathedral-window shelf, left",
      "z": -1.115,
      "y": 1.595,
      "w": 0.31,
      "h": 0.55,
      "depth": 0.13,
      "finish": "gold",
      "contents": "gothic tracery back with three spires, two columns, ledge at y~1.46 on brackets",
      "poseEvidence": "Green-wall pass 19 Dec 2026: measured from Aholo splat workshop-purple-led-exact.spz (orthographic), X5 IMG_20261215_001922_00_067.jpg, X5 IMG_20261215_001750_00_063.jpg, IMG_2683.JPG (iPhone pano, 14 Dec 17:27); +/-0.025 m. same model as slot 38; ledge ~3.5 cm lower than the right shelf"
    },
    {
      "slot": 37,
      "name": "Black round figure on left shelf",
      "z": -1.115,
      "y": 1.535,
      "w": 0.16,
      "h": 0.15,
      "depth": 0.134,
      "finish": "black, textured",
      "contents": "round black bird-like figure standing on the left shelf (identity not confirmed)",
      "poseEvidence": "Green-wall pass 19 Dec 2026: measured from Aholo splat workshop-purple-led-exact.spz (orthographic), X5 IMG_20261215_001922_00_067.jpg, IMG_2667 2.JPG (iPhone, 14 Dec 15:33), IMG_2683.JPG (iPhone pano, 14 Dec 17:27); +/-0.025 m. Candidate: catalog \"Fat Raven\" M045/M048 (170 x 168 x 150 mm) - size fits, NOT confirmed. depth = front of figure from wall.",
      "catalogCandidate": "Candidate: catalog \"Fat Raven\" M045/M048 (170 x 168 x 150 mm) - size fits, NOT confirmed. depth = front of figure from wall."
    },
    {
      "slot": 38,
      "name": "Gold cathedral-window shelf, right",
      "z": -3.24,
      "y": 1.6275,
      "w": 0.31,
      "h": 0.555,
      "depth": 0.13,
      "finish": "gold",
      "contents": "gothic tracery back with three spires, two columns, ledge at y~1.495 on brackets",
      "poseEvidence": "Green-wall pass 19 Dec 2026: measured from X5 IMG_20261215_001922_00_067.jpg, Aholo splat workshop-purple-led-exact.spz (orthographic), IMG_2683.JPG (iPhone pano, 14 Dec 17:27); +/-0.025 m."
    },
    {
      "slot": 39,
      "name": "Small black lamp on right shelf",
      "z": -3.325,
      "y": 1.6,
      "w": 0.09,
      "h": 0.2,
      "depth": 0.1,
      "finish": "black",
      "contents": "curved tentacle-like stand with a textured shade, standing on the right shelf",
      "poseEvidence": "Green-wall pass 19 Dec 2026: look from X5 IMG_20261215_001922_00_067.jpg, Aholo splat workshop-purple-led-exact.spz (orthographic), IMG_2683.JPG (iPhone pano, 14 Dec 17:27); +/-0.025 m. Possibly the catalog mini lamp (M057 shade mini / M058 base mini) - NOT confirmed. depth estimated.",
      "catalogCandidate": "Possibly the catalog mini lamp (M057 shade mini / M058 base mini) - NOT confirmed. depth estimated."
    },
    {
      "slot": 40,
      "name": "Black spiky object",
      "z": -3.335,
      "y": 1.932,
      "w": 0.12,
      "h": 0.11,
      "depth": 0.085,
      "finish": "black",
      "contents": "multi-legged/spiky object (spider- or crystal-like); identity not readable",
      "poseEvidence": "Green-wall pass 19 Dec 2026: measured from X5 IMG_20261215_001922_00_067.jpg, Aholo splat workshop-purple-led-exact.spz (orthographic), IMG_2683.JPG (iPhone pano, 14 Dec 17:27); +/-0.015 m."
    },
    {
      "slot": 41,
      "name": "Black coffin shelf",
      "z": -3.625,
      "y": 1.74,
      "w": 0.34,
      "h": 0.69,
      "depth": 0.13,
      "finish": "black exterior; red-on-black damask backing",
      "contents": "hexagonal coffin shelf, 3 shelves / 4 compartments (dividers at y~1.94, 1.755, 1.58); bottom compartment holds silver/white and black textured items (not readable)",
      "poseEvidence": "Green-wall pass 19 Dec 2026: measured from Aholo splat workshop-purple-led-exact.spz (orthographic), X5 IMG_20261215_001922_00_067.jpg, X5 IMG_20261215_001814_00_064.jpg, IMG_2683.JPG (iPhone pano, 14 Dec 17:27); +/-0.025 m. Roll not determinable (may hang a few degrees off level)."
    },
    {
      "slot": 42,
      "name": "Small white label, left",
      "z": -1.108,
      "y": 1.906,
      "w": 0.048,
      "h": 0.02,
      "depth": 0.002,
      "finish": "white",
      "contents": "small label/card; text not readable",
      "poseEvidence": "Green-wall pass 19 Dec 2026: measured from X5 IMG_20261215_001922_00_067.jpg, X5 IMG_20261215_001750_00_063.jpg; +/-0.01 m."
    },
    {
      "slot": 43,
      "name": "Small white label, right",
      "z": -3.228,
      "y": 1.947,
      "w": 0.035,
      "h": 0.015,
      "depth": 0.002,
      "finish": "white",
      "contents": "small label/card; text not readable",
      "poseEvidence": "Green-wall pass 19 Dec 2026: measured from X5 IMG_20261215_001922_00_067.jpg, X5 IMG_20261215_001750_00_063.jpg; +/-0.01 m."
    },
    {
      "slot": 44,
      "name": "Black object with colored-square face",
      "z": -1.048,
      "y": 1.213,
      "w": 0.12,
      "h": 0.16,
      "depth": 0.116,
      "finish": "black",
      "contents": "object with a Rubik's-cube-like face of colored squares (look); identity not readable",
      "poseEvidence": "Green-wall pass 19 Dec 2026: measured from Aholo splat workshop-purple-led-exact.spz (orthographic), X5 IMG_20261215_001750_00_063.jpg, IMG_2683.JPG (iPhone pano, 14 Dec 17:27); +/-0.025 m. near the left doorway edge"
    }
  ]
};
