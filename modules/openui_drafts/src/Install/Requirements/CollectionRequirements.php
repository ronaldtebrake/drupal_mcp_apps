<?php

declare(strict_types=1);

namespace Drupal\openui_drafts\Install\Requirements;

use Drupal\Component\Utility\Crypt;
use Drupal\Core\Config\FileStorage;
use Drupal\Core\Extension\InstallRequirementsInterface;
use Drupal\Core\Extension\Requirement\RequirementSeverity;
use Drupal\Core\Installer\InstallerKernel;

/**
 * Prevents an installation from adopting an unrelated bundle or field.
 */
final class CollectionRequirements implements InstallRequirementsInterface {

  /**
   * {@inheritdoc}
   */
  public static function getRequirements(): array {
    // When Drupal itself is being installed there may be no active storage.
    if (InstallerKernel::installationAttempted() || !\Drupal::hasService('config.storage')) {
      return [];
    }
    $conflicts = self::conflicts();
    return $conflicts ? [
      'openui_drafts.collection' => [
        'title' => t('OpenUI collection configuration'),
        'description' => t('Resolve these configuration name conflicts before installing OpenUI collection drafts: @names.', ['@names' => implode(', ', $conflicts)]),
        'severity' => RequirementSeverity::Error,
      ],
    ] : [];
  }

  /**
   * Returns names of bundle or field config that did not come from this module.
   *
   * Drupal keeps the hash of the original defaults across site-specific edits.
   * Check that origin, leaving display settings entirely under site control.
   *
   * @return string[]
   *   Conflicting config names.
   *
   * @see \Drupal\Core\Config\ConfigInstaller::createConfiguration()
   */
  public static function conflicts(): array {
    $existing = \Drupal::service('config.storage')->readMultiple([
      'node.type.openui_collection',
      'field.storage.node.field_openui_items',
      'field.field.node.openui_collection.field_openui_items',
    ]);
    $defaults = new FileStorage(dirname(__DIR__, 3) . '/config/optional');
    $conflicts = [];
    foreach ($existing as $name => $data) {
      if (($data['_core']['default_config_hash'] ?? NULL) !== Crypt::hashBase64(serialize($defaults->read($name)))) {
        $conflicts[] = $name;
      }
    }
    return $conflicts;
  }

}
