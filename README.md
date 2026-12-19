# Parcel damage check

I built this for my application to Roboflow. It looks at a photo of a parcel before a courier puts it into a locker and says accept or reject.

Try it on your own photo: https://vedantm1049.github.io/parcel-damage-check/

## Why lockers

At noon (one of the largest e-commerce groups in the Middle East) I launched noon Collect, a parcel locker network. It grew to 400+ lockers and about 40,000 orders a month across the UAE, Saudi Arabia and Egypt.

With a locker, nobody hands the parcel over in person. The courier drops it in and the customer opens the door later. If the box is damaged, there is no record of what it looked like when it went in. A photo at drop-off that gets checked straight away would give you that record, and would stop a damaged box from going in at all.

## What it does

It is a Roboflow Workflow with three steps:

1. SAM 3 finds the box in the photo and draws an outline around it.
2. Gemini 3.6 Flash looks at the photo and answers in a fixed format: is a parcel visible, is it damaged, what kind of damage (tear, crush, dent, wet, open, hole), and one line on why.
3. A simple rule turns that into a decision. Reject if it is damaged, if no box was found, or if the answer cannot be read. Accept otherwise.

Nothing is trained. The Workflow spec is in `workflow/`. The page linked above lets you upload a photo and see the decision, and it lists every test result. The page sends the photo to a small Netlify function (`netlify/functions/check.mjs`) that holds the Roboflow key, so the key is never in the browser.

## The data was most of the work

My first plan was to train a model on public datasets from Roboflow Universe. I looked closely at five of them before training anything, and none of them were usable as they were:

- **Damaged Parcel Detection (3,519 photos).** Every photo I checked showed a damaged box, in grey, grainy images. Both of its classes look like types of damage, one water damage and one tears and crushing. I found no intact boxes. Mixed with colour photos, a model could learn "grey photo means damaged".
- **Package Defect Detection (5,000 photos).** Only 39 damage labels out of about 11,000. The rest are labels like "box" and "package", or a class simply named "0".
- **Damaged Intact Box Dataset (581 photos).** The file names show how it was collected. Intact photos are mostly named `fooditemboxes` and `medicinepackagingboxes`, damaged ones `packagingboxesthataredamaged`. A model could learn "medicine carton is fine, brown shipping box is damaged", which is no use at a locker. One "damaged" sample I checked was a drawing of an intact box.
- **Damaged_Pakages_Detection (380 photos).** I planned to use this one as the test set. When I opened it, the first seven photos were the same parcel in different positions.
- **parcel detection (864 photos).** The best of the five, but 164 of its photos, 19% of the dataset, were taken within three and a half minutes on one night, all labelled intact. That is one or two boxes shot over and over. Photos from the same phone shoots sit in both the training and test splits, so a model trained on it would be tested on boxes it had already seen.

So I stopped trying to train and changed the question: can a ready-made model already do this job, and how do I measure that properly?

## How I tested it

I made a test set of 88 photos with one photo per box. For intact boxes I took every standalone image in the 864-photo dataset (stock photos and single uploads) plus one photo from each phone shoot. For damaged boxes I took a random sample of the standalone images, the same number as intact. No box shows up twice.

I went through them by hand using one rule: would I accept this parcel into a locker without a second look? I changed one label, a heavily re-taped box that was marked damaged but that I would accept. Three photos could not be read by the Workflow (two iPhone HEIC files and one broken file), which leaves 85.

`eval/testset.csv` lists every photo, where it came from and its label. `eval/results.csv` has the decision and the reason Gemini gave for each one.

## Results

| | |
|---|---|
| Damaged boxes caught | 43 of 43 |
| Intact boxes accepted | 40 of 42 |
| Correct overall | 83 of 85 |
| Photos it could not read | 3 |

Both mistakes were intact boxes that got rejected. One was the re-taped box. I would accept it, but heavy re-taping can also mean a box was damaged and patched somewhere earlier, which one photo cannot tell you. The other was this one, where Gemini said the bottom right corner was crushed:

![Box with a slightly crumpled bottom corner](docs/borderline-corner.jpg)

I labelled it intact, but I can see the argument.

The mistakes go the right way for a locker. A wrong reject costs the courier a few seconds to take another photo or flag it. A damaged box that gets accepted turns into a customer complaint with no record of when the damage happened.

One photo took about 3 seconds when I timed it. For cost, Roboflow's estimate for the Gemini step is roughly $0.003 to $0.01 per photo, plus a separate SAM 3 charge. I have not checked the actual usage bill yet.

## What this does not show

- **The test is too easy.** Most damaged photos are stock images of badly wrecked boxes, and most intact ones are clean. Real drop-offs will have small dents, scuffed corners and wet patches in bad light. 83 of 85 is a ceiling, not what a live locker would see.
- **85 photos is small.** One more mistake moves the numbers a lot.
- **It failed twice at random.** During testing Gemini sometimes ran past its answer length limit and the whole run failed. I raised the limit and added a fallback that rejects when the answer comes back empty. If Gemini throws an error, the Workflow can still stop instead of rejecting, and that needs handling before real use.
- **iPhone HEIC photos do not work.** A courier app would need to convert to JPG on the phone first.
- **It sees one side of the box.** Damage on the back or bottom is missed.

## What I would do next

1. Get 200 to 300 real drop-off photos from a locker operator, including the subtle cases, and run the same test on them.
2. Use this Workflow to pre-label those photos, check them by hand, and train a small RF-DETR model on them. Then compare it with the Gemini version on accuracy, speed and cost per photo. A trained model should be faster and cheaper, but only once the data is real.
3. Add a third outcome, "retake", for blurry or half-visible photos, so the courier is not told a good parcel is damaged.

## Files

- `workflow/parcel-damage-check.json`: the Roboflow Workflow spec
- `index.html`: upload page and every test result
- `netlify/functions/check.mjs`: runs the Workflow with the Roboflow key kept on the server
- `eval/testset.csv`: the 88 test photos, source and labels
- `eval/results.csv`: decision and reason for each photo
- `eval/score.py`: recomputes the numbers above (`python eval/score.py`)

## Data credits

Test photos come from [parcel detection](https://universe.roboflow.com/sinyens-workspace/parcel-detection-6qtdj) by sinyens Workspace on Roboflow Universe, CC BY 4.0. The photo above is from that dataset.

I also reviewed these datasets, all CC BY 4.0, but did not use them for the score: [Damaged Parcel Detection](https://universe.roboflow.com/nmd-lf3ie/damaged-parcel-detection) by NMD, [Package Defect Detection](https://universe.roboflow.com/upen-dyoxb/package-defect-detection-kez61-htvxh) by Upen, [Damaged Intact Box Dataset](https://universe.roboflow.com/damages-intact-box-dataset/damaged-intact-box-dataset-tnebp), and [Damaged_Pakages_Detection](https://universe.roboflow.com/neuronlab/damaged_pakages_detection) by NeuronLab.
