<?php

declare(strict_types=1);

namespace Drupal\openui_drafts_canvas\Form;

use Drupal\Core\Form\ConfirmFormBase;
use Drupal\Core\Form\FormStateInterface;
use Drupal\Core\Url;
use Drupal\node\NodeInterface;
use Drupal\openui_drafts_canvas\CollectionPages;
use Symfony\Component\DependencyInjection\ContainerInterface;

/**
 * Confirms the page title and references before opening the Canvas editor.
 */
final class CreatePageForm extends ConfirmFormBase {

  /**
   * The saved collection being handed to Canvas.
   */
  protected NodeInterface $collection;

  public function __construct(
    protected CollectionPages $pages,
  ) {}

  /**
   * {@inheritdoc}
   */
  public static function create(ContainerInterface $container): self {
    return new self($container->get('openui_drafts_canvas.pages'));
  }

  /**
   * {@inheritdoc}
   */
  public function getFormId(): string {
    return 'openui_canvas_create_page';
  }

  /**
   * {@inheritdoc}
   */
  public function getQuestion() {
    return $this->t('Create an unpublished Canvas page for @title?', ['@title' => $this->collection->getTitle()]);
  }

  /**
   * {@inheritdoc}
   */
  public function getDescription() {
    return $this->t('Canvas editors can see this draft. Reorder or edit its cards independently of the collection. Each card displays the latest accessible content.');
  }

  /**
   * {@inheritdoc}
   */
  public function getCancelUrl(): Url {
    return $this->collection->toUrl();
  }

  /**
   * {@inheritdoc}
   */
  public function getConfirmText() {
    return $this->t('Create draft and open Canvas');
  }

  /**
   * {@inheritdoc}
   */
  public function buildForm(array $form, FormStateInterface $form_state, ?NodeInterface $node = NULL): array {
    $this->collection = $node;
    $form['#cache']['max-age'] = 0;
    try {
      $review = $this->pages->review($node);
    }
    catch (\InvalidArgumentException $exception) {
      $form['message'] = ['#plain_text' => $exception->getMessage()];
      return $form;
    }
    $form['items'] = [
      '#theme' => 'item_list',
      '#list_type' => 'ol',
      '#items' => array_map(static fn(array $item) => ['#plain_text' => $item['title']], $review['items']),
    ];
    $form['digest'] = ['#type' => 'hidden', '#default_value' => CollectionPages::digest($review)];
    return parent::buildForm($form, $form_state);
  }

  /**
   * {@inheritdoc}
   */
  public function submitForm(array &$form, FormStateInterface $form_state): void {
    try {
      $page = $this->pages->create($this->collection, (string) $form_state->getValue('digest'));
      $form_state->setRedirectUrl($page->toUrl('edit-form'));
    }
    catch (\InvalidArgumentException $exception) {
      $this->messenger()->addError($this->t('Cannot create the Canvas draft. @reason', ['@reason' => $exception->getMessage()]));
    }
  }

}
