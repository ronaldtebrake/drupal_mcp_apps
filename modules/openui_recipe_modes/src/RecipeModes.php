<?php

declare(strict_types=1);

namespace Drupal\openui_recipe_modes;

use Drupal\Core\Entity\Entity\EntityViewDisplay;

/**
 * Identifies the optional Umami displays and their explicit binding policy.
 */
final class RecipeModes {

  public const MODES = ['openui_guest', 'openui_kitchen', 'openui_shopping', 'openui_print'];

  /**
   * Avoid rendering a site's default display if a view mode is disabled.
   */
  public static function checkDisplay(string $mode): void {
    if (!EntityViewDisplay::load('node.recipe.' . $mode)?->status()) {
      throw new \InvalidArgumentException('Enable the requested Umami recipe display first.');
    }
  }

}
