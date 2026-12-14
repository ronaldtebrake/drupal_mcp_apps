<?php

declare(strict_types=1);

namespace Drupal\openui_umami\Form;

use Drupal\Core\Access\CsrfRequestHeaderAccessCheck;
use Drupal\Core\Access\CsrfTokenGenerator;
use Drupal\Core\Form\FormBase;
use Drupal\Core\Form\FormStateInterface;
use Drupal\Core\Url;
use Drupal\openui_umami\UmamiRenderer;
use Symfony\Component\DependencyInjection\ContainerInterface;

/** A normal Drupal form enhanced by the optional streamed recipe consumer. */
final class AskForm extends FormBase {

  public function __construct(private readonly UmamiRenderer $renderer, private readonly CsrfTokenGenerator $csrf) {}

  public static function create(ContainerInterface $container): static {
    return new static($container->get('openui_umami.renderer'), $container->get('csrf_token'));
  }

  public function getFormId(): string {
    return 'openui_umami_ask';
  }

  public function buildForm(array $form, FormStateInterface $form_state): array {
    $prompt = 'Show me quick dinners for four.';
    $boot = $this->renderer->start();
    $catalog = $boot['umami_config']['catalog'];
    unset($boot['umami_config']);
    $form['#attributes']['data-openui-umami-form'] = TRUE;
    $form['prompt'] = [
      '#type' => 'textarea',
      '#title' => $this->t('What would you like to cook?'),
      '#default_value' => $prompt,
      '#rows' => 2,
      '#required' => TRUE,
      '#attributes' => ['data-openui-umami-prompt' => TRUE, 'maxlength' => 4000],
    ];
    $form['actions'] = ['#type' => 'actions'];
    $form['actions']['submit'] = ['#type' => 'submit', '#value' => $this->t('Find recipes'), '#attributes' => ['data-openui-umami-submit' => TRUE]];
    $form['actions']['compare'] = ['#type' => 'button', '#submit_button' => FALSE, '#value' => $this->t('Compare these recipes'), '#disabled' => TRUE, '#attributes' => ['data-openui-umami-compare' => TRUE]];
    $form['actions']['stop'] = ['#type' => 'button', '#submit_button' => FALSE, '#value' => $this->t('Stop'), '#attributes' => ['data-openui-umami-stop' => TRUE, 'hidden' => TRUE]];
    $form['noscript'] = ['#type' => 'html_tag', '#tag' => 'noscript', '#value' => $this->t('Enable JavaScript to ask this site, or browse the recipes below.')];
    $form['#attached'] = [
      'library' => ['openui_umami/ask'],
      'drupalSettings' => ['openuiUmami' => [
        'boot' => $boot,
        'endpoint' => Url::fromRoute('openui_umami.render')->toString(),
        'generationEndpoint' => Url::fromRoute('openui_umami.generate')->toString(),
        'token' => $this->csrf->get(CsrfRequestHeaderAccessCheck::TOKEN_KEY),
        'catalog' => $catalog,
        'defaultPrompts' => ['discovery' => $prompt, 'comparison' => 'Compare these recipes by preparation time, cooking time, servings and ingredients.'],
      ]],
    ];
    $form['#cache'] = ['max-age' => 0, 'contexts' => ['user', 'user.permissions', 'languages:language_content']];
    return $form;
  }

  public function submitForm(array &$form, FormStateInterface $form_state): void {
    $this->messenger()->addWarning($this->t('Enable JavaScript to ask this site, or use the recipe listing.'));
  }

}
