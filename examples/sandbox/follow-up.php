<?php

declare(strict_types=1);

use Drupal\media\Entity\Media;
use Drupal\node\Entity\Node;

// Recreate the extra recipe from the film in the fresh sandbox build. Keep
// its original node ID so the recorded OpenUI Lang edit can run verbatim.
$images = \Drupal::entityTypeManager()->getStorage('media')->loadByProperties([
  'bundle' => 'image',
  'name' => 'Mushrooms Umami',
  'status' => 1,
]);
$image = reset($images);
$pasta = Node::load(3);
if (!$image instanceof Media || !$pasta || Node::load(20)) {
  throw new RuntimeException('Expected a fresh Umami installation and its mushroom photo.');
}

$toast = Node::create([
  'type' => 'recipe',
  'title' => 'Garlic mushrooms on toast',
  'langcode' => 'en',
  'status' => 1,
  'moderation_state' => 'published',
  'uid' => 1,
  'field_recipe_category' => $pasta->get('field_recipe_category')->getValue(),
  'field_media_image' => $image->id(),
  'field_difficulty' => 'easy',
  'field_preparation_time' => 3,
  'field_cooking_time' => 7,
  'field_number_of_servings' => 2,
  'field_summary' => [
    'value' => 'Golden mushrooms, garlic and parsley on thick slices of sourdough.',
    'format' => 'basic_html',
  ],
  'field_ingredients' => [
    '300 g chestnut mushrooms',
    '1 garlic clove',
    '1 tbsp olive oil',
    '4 slices of sourdough',
    'A handful of flat-leaf parsley',
    'Salt and black pepper',
  ],
  'field_recipe_instruction' => [
    'value' => '<ol>
      <li>Slice the mushrooms, crush the garlic and chop the parsley.</li>
      <li>Heat the oil in a wide frying pan. Fry the mushrooms for 6 minutes until golden, stirring occasionally.</li>
      <li>Toast the sourdough while the mushrooms cook.</li>
      <li>Add the garlic to the pan for the last minute. Stir in the parsley, season and spoon over the toast.</li>
    </ol>',
    'format' => 'basic_html',
  ],
]);
$toast->save();
if ((int) $toast->id() !== 20) {
  throw new RuntimeException('The sandbox recipe does not match the recorded edit.');
}
