<?php

declare(strict_types=1);

namespace Drupal\openui_umami\Plugin\Block;

use Drupal\Core\Access\AccessResult;
use Drupal\Core\Block\Attribute\Block;
use Drupal\Core\Block\BlockBase;
use Drupal\Core\Form\FormBuilderInterface;
use Drupal\Core\Plugin\ContainerFactoryPluginInterface;
use Drupal\Core\Session\AccountInterface;
use Drupal\Core\StringTranslation\TranslatableMarkup;
use Drupal\openui_umami\Form\AskForm;
use Symfony\Component\DependencyInjection\ContainerInterface;

/** Adds an ordinary themed Drupal form without replacing the recipe page. */
#[Block(id: 'openui_umami_ask', admin_label: new TranslatableMarkup('Ask this site'), category: new TranslatableMarkup('OpenUI'))]
final class AskBlock extends BlockBase implements ContainerFactoryPluginInterface {

  public function __construct(array $configuration, $plugin_id, $plugin_definition, private readonly FormBuilderInterface $forms) {
    parent::__construct($configuration, $plugin_id, $plugin_definition);
  }

  public static function create(ContainerInterface $container, array $configuration, $plugin_id, $plugin_definition): static {
    return new static($configuration, $plugin_id, $plugin_definition, $container->get('form_builder'));
  }

  protected function blockAccess(AccountInterface $account) {
    return AccessResult::allowedIf($account->isAuthenticated())->cachePerUser()->andIf(AccessResult::allowedIfHasPermissions($account, ['generate openui umami', 'use mcp apps composer', 'render openui content']));
  }

  public function build(): array {
    return [
      '#type' => 'container',
      '#attributes' => ['data-openui-umami' => TRUE],
      'form' => $this->forms->getForm(AskForm::class),
      'output' => ['#type' => 'container', '#attributes' => ['data-openui-umami-output' => TRUE]],
      '#cache' => ['max-age' => 0, 'contexts' => ['user', 'user.permissions', 'languages:language_content']],
    ];
  }

}
