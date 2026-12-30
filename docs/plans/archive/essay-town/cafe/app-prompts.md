# アプリ用の街と住宅

画面資料の[生成指示](prompts.md)と絵をもとに、内蔵の image_gen でアプリ用の背景と部品を用意した。配信用の画像は WebP に変換。広場の住人と家は背景から独立しており、保存されたデータに合わせて並ぶ。

[街の表示例](app-town.jpg)・[仕上げの表示例](app-finish.jpg)・[完成後の表示例](app-done.jpg) は検証用の記録を使ったアプリの画面。

## [大きさの選択と空き地](../../../../../web/town/plots.webp)

[画面資料の絵](plots.png)を WebP に変換した。

## [街の背景](../../../../../web/town/town.webp)

[参照画像](street.png)

Use case: precise-object-edit. Make the CLEAN BACKGROUND plate for this same 16:9 widescreen game. Remove the four houses and construction site from the upper half and ALL the human characters in the plaza, keeping everything else in place. Behind the row of FIVE garden gates, make one continuous EMPTY broad strip of sunny green lawn, for five game sprites later. No shrubs or paths inside this grass field, absolutely nothing but flat unbroken lawn across the image from 22% to 44% of image height. No construction or buildings up there. Keep the trees at the top, let a little winding river show through them. Keep the golden lamps, flower clusters and the low fence with five gates along the bottom of this grass, EXACTLY as before at 47 percent image height, with gates spaced evenly, at 10%,30%,50%,70%,90% horizontally. Keep the whole bottom half precisely as the original including the white cat, watermill bakery, tables and yellow umbrellas, mint food truck, river and bridge but NO PEOPLE. Do not change camera, crop, illumination, colors or polished 3D toy style. No UI, letters, numbers or words.

### 生成結果に対する追加の指示

Edit the supplied 16:9 game environment. Edit ONLY the blank rectangular lawn in the upper half to add a wildflower meadow. Preserve the broad empty short lawn, but naturalize it with 5 small winding tan stepping stone paths leading upwards a short way from each of the five gates, low garden flowerbeds, a variety of pink hydrangeas, small clover, white daisy patches, soft dappled shadows and a few small rounded shrubs along the sides of the paths. Wide swath of green grass still clear and flat for placing house sprites later. No structures, no trees on lawn, no characters, no text. Maintain all existing scenery and gate locations exactly, no changes in lower half.

## [住宅と建てかけの家](../../../../../web/town/homes.webp)

[参照画像](street.png)

Use case: background-extraction. Make a fully transparent 3:2 landscape PNG game sprite sheet, THREE columns and TWO rows. Each subject centered in its own invisible square with 5% transparent padding. Extract and isolate the FOUR completed houses and the one unfinished house in the upper half of the original. Preserve the exact charming 3D detail and designs, same viewing angle, shading, flowerpots, steps and warm windows. No ground plane or sky. Top row left to right: (1) cream cottage with terracotta roof and bike (2) red brick bungalow with blue door (3) two-story balcony family home. Bottom row left to right: (4) pale mint siding cottage and watering can (5) unfinished house, exposed wood frame, low brick walls and ladder (6) NEW matching medium cream cottage with green roof and dormer window. No bakery, people, garden gates, fence, text or other elements. Entire buildings, no touching, no overlap. True transparent alpha background.

## [住人](../../../../../web/town/people.webp)

[参照画像](residents.png)

Use case: background-extraction. Remove only the white background of this 4-column 2-row game character sprite sheet, make it truly TRANSPARENT. Preserve the exact proportions, position, order, pose, design, clothing and expressions of all 8 full-body 3D characters, each with feet intact and just inside their own square cell, no crossing the middle row boundary. Wide aspect ratio 2:1. Alpha transparent background, no extra elements, no shadows, no text.

## [家具](../../../../../web/town/items.webp)

[参照画像](items.png)

Use case: background-extraction. Remove the white background of this 6-column 4-row game sprite sheet, make it truly transparent. Precisely preserve the 24 original items IN THE SAME ORDER and design. Center each in its own equally sized square cell with a little padding so that they can be separated. Landscape 3:2. Row 1 pot, cup, piggy bank, clock, calendar, bed. Row 2 sofa, tv, laptop, phone, bookcase, globe. Row 3 suitcase, bicycle, soccer ball, scale, plant, dog. Row 4 guitar, gift, toy blocks, washer, man, framed picture. No extra markings, text, shadow or background.

## [部屋の断面](../../../../../web/town/room.webp)

[参照画像](finish.png)

Use case: precise-object-edit. Create the empty room game background. Same landscape 16:9 aspect. Keep the original beautiful outdoor background, roofless 3D cutaway and open front, warm wood floor and red brick walls with curtained windows. REMOVE every single item and light fixture inside the house: NO furniture, rugs, lamps, hanging cords, props, pot, scale, suitcase or ball. Remove the entire center divider. Make one empty large continuous room with THREE evenly spaced identically sized curtained windows on the far wall. Remove the fence, gate and entrance path, replace with an empty strip of grass. Camera a little higher above to see the entire warm wood floor to place pieces on later, floor should be the largest feature taking up most of the bottom half of image. Zoom in slightly, house should take up 85% width. No text, labels, characters or UI.

## [窓が2つの断面](../../../../../web/town/pair.webp)

3つの窓がある断面の生成結果を使用。

Accurate game background variant. Keep all geometry colors lighting and framing of this 16:9 empty brick cutaway exactly. Change ONLY the number and placement of windows on the back wall. There should be precisely TWO large white curtained windows on the rear wall, centered at 34% and 66% of image width. A large vertical strip of plain brick between the two at the center of the wall, where I will add a partition later. Do not add anything else. Preserve the side windows, the completely EMPTY wood floor, grass strip and the landscape. No text, lamps, people, extra walls or props.

## [引っ越し先の庭](../../../../../web/town/garden.webp)

[参照画像](done.png)

Use case: precise-object-edit. Create the clean BACKGROUND plate for an interactive game. Same square composition. Remove the entire red brick house and the girl and cat. Remove fence and gate. Remove any stakes. Keep landscape, colorful planters, trees, string lights, creek on the left, two moving boxes at front right, lawn, central stone walkway and the original cozy style. The center MUST be an EMPTY SUNNY GRASS FIELD with only lawn across the whole image width in the middle. A very large house sprite will be placed on this lawn later with doorstep at 68% from top, so leave the upper two thirds clear of anything but grass, trees at the back, stream and distant lights. Keep all boxes and foreground plants at the very bottom corners. Absolutely no people or text, no central house or other central objects, no bare brown building plot.
