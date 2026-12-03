## ADDED Requirements

### Requirement: Several passages can be gathered into one mapping

Where a member may map, the hand-map card MUST let them add further passages to
the mapping it offers, from the page shown or any other page of the document,
by selecting words or by choosing a paragraph, and MUST let them remove any part
again. With more than one part, the card MUST list every part by page and
paragraph number with the words that will be stored. Adding, removing and
submitting MUST be buttons at least 44 pixels high that work by keyboard and by
touch, with no drag and nothing shown only on hover. While the card is open, the
original view MUST show every part's lines as selected. The selected words MUST
NOT be put in the URL.

#### Scenario: Gathering a paragraph from the next page
- **WHEN** a member selects the last paragraph of page 2, chooses *Add a passage*, goes to page 3 and selects its first sentence
- **THEN** the card lists page 2's paragraph and page 3's sentence, and submitting it records one claim over both

#### Scenario: Removing a part
- **WHEN** the card lists three parts and the member chooses *Remove* on the second
- **THEN** the card lists the other two, and submitting it records only those

#### Scenario: Leaving add mode
- **WHEN** a member chooses *Add a passage* and then *Cancel*
- **THEN** the next selection replaces the parts instead of adding to them

## MODIFIED Requirements

### Requirement: A selection maps to the words the member selected

The excerpt offered for a selection MUST, in both the text view and the original
view, be the occurrence of the selected words where the selection began, not the
first occurrence in the paragraph. It MUST be found despite differences in
whitespace and line breaks, and despite a word hyphenated across a line that
extraction joined back together. The card MUST show the passage's own stored words
for that range. A selection that runs from one paragraph into another, including
across a page break in the original view, MUST be offered as one mapping over
every paragraph it touches: the first from where the selection began to its end,
the last from its start to where the selection ended, and any in between whole.
Headings it crosses MUST be left out. A selection touching more than twelve
paragraphs MUST NOT be offered, and the member MUST be told to select fewer or to
add them one at a time.

#### Scenario: A phrase that appears twice
- **WHEN** a paragraph says "the council decides" in its first and third sentences, and the member selects the one in the third sentence
- **THEN** the excerpt range covers the third sentence's occurrence

#### Scenario: A word hyphenated across a line
- **WHEN** the PDF shows "regen-" at the end of one line and "erative" at the start of the next, and the member selects across both
- **THEN** the excerpt is found, and the card shows "regenerative" as the passage stores it

#### Scenario: A selection across two paragraphs
- **WHEN** a member selects from the last sentence of one paragraph into the first sentence of the next, in either view
- **THEN** the card offers both paragraphs as one mapping, with the first paragraph's last sentence and the second paragraph's first sentence as their excerpts

#### Scenario: A selection across a page break in the original view
- **WHEN** a member drags from the last lines of page 2 onto the first lines of page 3, past the running footer
- **THEN** the card offers the two paragraphs as one mapping, and neither excerpt includes the footer

#### Scenario: A selection across too many paragraphs
- **WHEN** a member selects across fifteen paragraphs
- **THEN** no card is offered, and a message says to select fewer or add them one at a time

#### Scenario: Words the passage does not contain
- **WHEN** the selected words cannot be found in the passage text they started in
- **THEN** the paragraph is offered to be mapped whole, and no excerpt range is submitted
