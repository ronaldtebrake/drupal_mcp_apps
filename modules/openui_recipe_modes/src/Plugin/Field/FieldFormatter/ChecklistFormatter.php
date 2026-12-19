<?php

declare(strict_types=1);

namespace Drupal\openui_recipe_modes\Plugin\Field\FieldFormatter;

use Drupal\Core\Field\Attribute\FieldFormatter;
use Drupal\Core\Field\FieldItemListInterface;
use Drupal\Core\Field\FormatterBase;
use Drupal\Core\StringTranslation\TranslatableMarkup;

/**
 * Renders each plain-text item as a local, non-submitting checkbox.
 */
#[FieldFormatter(
  id: 'openui_checklist',
  label: new TranslatableMarkup('Checklist'),
  field_types: ['string'],
)]
final class ChecklistFormatter extends FormatterBase {

  /**
   * {@inheritdoc}
   */
  public function viewElements(FieldItemListInterface $items, $langcode): array {
    $elements = [];
    foreach ($items as $delta => $item) {
      // An implicit label also works when a recipe appears twice on a page.
      $elements[$delta] = [
        '#type' => 'inline_template',
        '#template' => '<label class="openui-check"><input type="checkbox"><span>{{ value }}</span></label>',
        '#context' => ['value' => $item->get('value')->getValue()],
      ];
    }
    return $elements;
  }

}
