<?php

declare(strict_types=1);

namespace Drupal\openui_drafts\Form;

use Drupal\Core\Form\FormBase;
use Drupal\Core\Form\FormStateInterface;
use Drupal\openui_drafts\CollectionDrafts;
use Symfony\Component\DependencyInjection\ContainerInterface;

/**
 * Two-step Drupal Form API host for a reviewed collection.
 */
final class CollectionForm extends FormBase {

  public function __construct(
    protected CollectionDrafts $drafts,
  ) {}

  /**
   * {@inheritdoc}
   */
  public static function create(ContainerInterface $container): self {
    return new self($container->get('openui_drafts.collection'));
  }

  /**
   * {@inheritdoc}
   */
  public function getFormId(): string {
    return 'openui_drafts_collection';
  }

  /**
   * {@inheritdoc}
   */
  public function buildForm(array $form, FormStateInterface $form_state, ?string $session_id = NULL): array {
    $form_state->set('session_id', $session_id);
    $review = $form_state->get('review');
    $form['#cache']['max-age'] = 0;
    $form['description'] = [
      '#markup' => $this->t('Create an unpublished collection of references to the original content. Changes to the referenced content will appear when the collection is viewed.'),
    ];
    $form['title'] = [
      '#type' => 'textfield',
      '#title' => $this->t('Collection title'),
      '#maxlength' => 255,
      '#required' => TRUE,
      '#access' => !$review,
    ];
    if ($review) {
      $form['summary'] = [
        '#theme' => 'item_list',
        '#title' => $review['title'],
        '#list_type' => 'ol',
        '#items' => array_map(static fn(array $item) => ['#plain_text' => $item['title']], $review['items']),
      ];
      $form['confirm'] = [
        '#type' => 'checkbox',
        '#title' => $this->t('I reviewed the title and collection items.'),
        '#required' => TRUE,
      ];
    }
    $form['actions'] = ['#type' => 'actions'];
    $form['actions']['submit'] = [
      '#type' => 'submit',
      '#value' => $review ? $this->t('Create unpublished draft') : $this->t('Review collection'),
    ];
    if ($review) {
      $form['actions']['back'] = [
        '#type' => 'submit',
        '#value' => $this->t('Change title'),
        '#submit' => ['::back'],
        '#limit_validation_errors' => [],
      ];
    }
    return $form;
  }

  /**
   * Returns to the title step without creating a collection.
   */
  public function back(array &$form, FormStateInterface $form_state): void {
    $form_state->set('review', NULL)->setRebuild();
  }

  /**
   * {@inheritdoc}
   */
  public function submitForm(array &$form, FormStateInterface $form_state): void {
    $session = $form_state->get('session_id');
    $review = $form_state->get('review');
    try {
      if (!$review) {
        $summary = $this->drafts->review($session, $form_state->getValue('title'));
        $form_state->set('review', $summary)->setRebuild();
        return;
      }
      $node = $this->drafts->create($session, $review['token']);
      $this->messenger()->addStatus($this->t('Created an unpublished collection. You can now edit its references.'));
      $form_state->setRedirect('entity.node.edit_form', ['node' => $node->id()]);
    }
    catch (\InvalidArgumentException $exception) {
      $this->messenger()->addError($this->t('Unable to create the collection. @reason', ['@reason' => $exception->getMessage()]));
      $form_state->set('review', NULL)->setRebuild();
    }
  }

}
